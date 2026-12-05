// Facturas de compra: borrador → confirmada (suma stock y actualiza costo promedio) → anulada (revierte).
// Confirmar y anular ocurren en una sola transacción: la factura y el inventario se guardan juntos o nada.
import type Database from 'better-sqlite3'
import type { DatosFactura, EstadoFactura, FacturaCompra, LineaFactura, ResumenFactura, VistaPreviaFactura } from '@compartido/tipos'
import { calcularFactura } from '@compartido/reglas/compras'
import { precioSugerido, promedioPonderado, revertirPromedio } from '@compartido/reglas/costos'
import { margenGeneral } from './inventario'

const ESTADOS: EstadoFactura[] = ['borrador', 'confirmada', 'anulada']

export function ivaNoDescontable(db: Database.Database, empresaId: number): boolean {
  const f = db.prepare("SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = 'iva_compras_no_descontable'").get(empresaId) as { valor: string } | undefined
  return f?.valor === '1'
}

/** Hoy en hora local, AAAA-MM-DD. */
export function hoyLocal(ahora = new Date()): string {
  const d = (n: number): string => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${d(ahora.getMonth() + 1)}-${d(ahora.getDate())}`
}

const entero = (v: unknown, campo: string, min = 0): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > 1e12) {
    throw new Error(min > 0 ? `${campo} debe ser un número entero mayor que cero.` : `${campo} debe ser un número entero sin negativos.`)
  }
  return v
}

/** Valida y normaliza lo que manda la pantalla. Lanza un error claro si algo no sirve. */
function validar(db: Database.Database, empresaId: number, d: DatosFactura): DatosFactura {
  if (!db.prepare('SELECT 1 FROM proveedores WHERE id = ? AND empresa_id = ?').get(d.proveedorId, empresaId)) throw new Error('Elige el proveedor de la factura.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha) || Number.isNaN(new Date(`${d.fecha}T12:00:00`).getTime())) throw new Error('Escribe la fecha de la factura.')
  if (d.fecha > hoyLocal(new Date(Date.now() + 86400000))) throw new Error('La fecha de la factura no puede ser futura.')
  if (d.reparto !== 'valor' && d.reparto !== 'cantidad') throw new Error('Elige cómo repartir el flete.')
  const numero = String(d.numero ?? '').trim().slice(0, 40)
  const observaciones = String(d.observaciones ?? '').trim().slice(0, 500)
  entero(d.flete, 'El flete'); entero(d.otrosCostos, 'Otros costos'); entero(d.iva, 'El IVA')
  if (!Array.isArray(d.lineas) || d.lineas.length === 0) throw new Error('Agrega al menos un producto a la factura.')
  if (d.lineas.length > 300) throw new Error('La factura tiene demasiadas líneas.')
  for (const l of d.lineas) {
    const p = db.prepare('SELECT nombre FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1').get(l.productoId, empresaId) as { nombre: string } | undefined
    if (!p) throw new Error('Un producto de la factura ya no está en el catálogo.')
    entero(l.cantidad, `La cantidad de ${p.nombre}`, 1)
    entero(l.subtotal, `El valor de ${p.nombre}`, 1)
  }
  return { ...d, numero, observaciones }
}

function exigirNumeroUnico(db: Database.Database, empresaId: number, proveedorId: number, numero: string, id?: number): void {
  if (!numero) return
  const otra = db.prepare(`SELECT id, estado FROM facturas_compra WHERE empresa_id = ? AND proveedor_id = ? AND lower(trim(numero)) = lower(?)
    AND estado <> 'anulada' AND id <> ?`).get(empresaId, proveedorId, numero, id ?? 0) as { id: number; estado: string } | undefined
  if (otra) throw new Error(`Ya está registrada la factura ${numero} de este proveedor${otra.estado === 'borrador' ? ' (en borrador)' : ''}.`)
}

/** Crea o corrige un borrador. Todavía no toca el inventario. */
export function guardarBorrador(db: Database.Database, empresaId: number, usuarioId: number, datos: DatosFactura): FacturaCompra {
  const d = validar(db, empresaId, datos)
  return db.transaction(() => {
    exigirNumeroUnico(db, empresaId, d.proveedorId, d.numero, d.id)
    const calc = calcularFactura(d.lineas, { ...d, ivaNoDescontable: ivaNoDescontable(db, empresaId) })
    let id = d.id
    if (id) {
      const f = db.prepare('SELECT estado FROM facturas_compra WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { estado: EstadoFactura } | undefined
      if (!f) throw new Error('Esa factura no existe.')
      if (f.estado !== 'borrador') throw new Error('Esta factura ya está confirmada: para corregirla, anúlala y regístrala de nuevo.')
      db.prepare(`UPDATE facturas_compra SET proveedor_id = ?, numero = ?, fecha = ?, flete = ?, otros_costos = ?, iva = ?, reparto = ?,
        observaciones = ?, subtotal = ?, total = ? WHERE id = ?`).run(d.proveedorId, d.numero, d.fecha, d.flete, d.otrosCostos, d.iva, d.reparto, d.observaciones, calc.subtotal, calc.total, id)
      db.prepare('DELETE FROM detalle_factura WHERE factura_id = ?').run(id)
    } else {
      id = Number(db.prepare(`INSERT INTO facturas_compra (empresa_id, proveedor_id, numero, fecha, flete, otros_costos, iva, reparto, observaciones, subtotal, total, creada_por)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(empresaId, d.proveedorId, d.numero, d.fecha, d.flete, d.otrosCostos, d.iva, d.reparto, d.observaciones, calc.subtotal, calc.total, usuarioId).lastInsertRowid)
    }
    const ins = db.prepare('INSERT INTO detalle_factura (factura_id, producto_id, cantidad, subtotal, parte_costos, parte_iva, costo_unitario) VALUES (?, ?, ?, ?, ?, ?, ?)')
    d.lineas.forEach((l, i) => ins.run(id, l.productoId, l.cantidad, l.subtotal, calc.lineas[i].parteCostos, calc.lineas[i].parteIva, calc.lineas[i].costoUnitario))
    return obtenerFactura(db, empresaId, id!)
  })()
}

export function borrarBorrador(db: Database.Database, empresaId: number, id: number): void {
  db.transaction(() => {
    const f = db.prepare('SELECT estado FROM facturas_compra WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { estado: EstadoFactura } | undefined
    if (!f) throw new Error('Esa factura no existe.')
    if (f.estado !== 'borrador') throw new Error('Solo se pueden borrar los borradores. Una factura confirmada se anula.')
    db.prepare('UPDATE ordenes_compra SET factura_id = NULL WHERE factura_id = ?').run(id)
    db.prepare('DELETE FROM facturas_compra WHERE id = ?').run(id)
  })()
}

export function obtenerFactura(db: Database.Database, empresaId: number, id: number): FacturaCompra {
  const f = db.prepare(`SELECT f.id, f.proveedor_id AS proveedorId, p.nombre AS proveedor, f.numero, f.fecha, f.flete, f.otros_costos AS otrosCostos,
      f.iva, f.reparto, f.iva_no_descontable AS ivaNoDescontable, f.observaciones, f.estado, f.subtotal, f.total, f.orden_id AS ordenId,
      COALESCE(uc.nombre, '') AS creadaPor, COALESCE(uf.nombre, '') AS confirmadaPor, f.confirmada_en AS confirmadaEn,
      COALESCE(ua.nombre, '') AS anuladaPor, f.anulada_en AS anuladaEn, COALESCE(f.motivo_anulacion, '') AS motivoAnulacion
    FROM facturas_compra f JOIN proveedores p ON p.id = f.proveedor_id
      LEFT JOIN usuarios uc ON uc.id = f.creada_por LEFT JOIN usuarios uf ON uf.id = f.confirmada_por LEFT JOIN usuarios ua ON ua.id = f.anulada_por
    WHERE f.id = ? AND f.empresa_id = ?`).get(id, empresaId) as (Omit<FacturaCompra, 'lineas' | 'ivaNoDescontable'> & { ivaNoDescontable: number }) | undefined
  if (!f) throw new Error('Esa factura no existe.')
  const lineas = db.prepare(`SELECT d.producto_id AS productoId, p.nombre AS producto, COALESCE(u.abreviatura, 'und') AS unidad, d.cantidad, d.subtotal,
      d.parte_costos AS parteCostos, d.parte_iva AS parteIva, COALESCE(d.costo_unitario, 0) AS costoUnitario,
      d.stock_anterior AS stockAnterior, d.costo_anterior AS costoAnterior, d.costo_nuevo AS costoNuevo
    FROM detalle_factura d JOIN productos p ON p.id = d.producto_id LEFT JOIN unidades u ON u.id = p.unidad_id
    WHERE d.factura_id = ? ORDER BY d.id`).all(id) as LineaFactura[]
  return { ...f, ivaNoDescontable: !!f.ivaNoDescontable, lineas }
}

export function listarFacturas(db: Database.Database, empresaId: number, filtro: { desde?: string; hasta?: string; proveedorId?: number | null; estado?: EstadoFactura | null } = {}): ResumenFactura[] {
  const cond = ['f.empresa_id = ?']
  const args: (string | number)[] = [empresaId]
  if (filtro.desde && /^\d{4}-\d{2}-\d{2}$/.test(filtro.desde)) { cond.push('f.fecha >= ?'); args.push(filtro.desde) }
  if (filtro.hasta && /^\d{4}-\d{2}-\d{2}$/.test(filtro.hasta)) { cond.push('f.fecha <= ?'); args.push(filtro.hasta) }
  if (filtro.proveedorId) { cond.push('f.proveedor_id = ?'); args.push(filtro.proveedorId) }
  if (filtro.estado && ESTADOS.includes(filtro.estado)) { cond.push('f.estado = ?'); args.push(filtro.estado) }
  return db.prepare(`SELECT f.id, f.proveedor_id AS proveedorId, p.nombre AS proveedor, f.numero, f.fecha, f.estado, f.total, f.iva,
      (SELECT COUNT(*) FROM detalle_factura d WHERE d.factura_id = f.id) AS lineas
    FROM facturas_compra f JOIN proveedores p ON p.id = f.proveedor_id
    WHERE ${cond.join(' AND ')} ORDER BY f.fecha DESC, f.id DESC LIMIT 500`).all(...args) as ResumenFactura[]
}

/** Cómo quedará cada producto al confirmar y qué precio se sugiere (costo nuevo × (1 + margen)). */
export function vistaPrevia(db: Database.Database, empresaId: number, id: number): VistaPreviaFactura {
  const f = obtenerFactura(db, empresaId, id)
  const noDesc = f.estado === 'borrador' ? ivaNoDescontable(db, empresaId) : f.ivaNoDescontable
  const calc = calcularFactura(f.lineas, { ...f, ivaNoDescontable: noDesc })
  const general = margenGeneral(db, empresaId)
  // Varias líneas del mismo producto se acumulan en orden, igual que al confirmar.
  const estado = new Map<number, { stock: number; costo: number }>()
  const lineas = f.lineas.map((l, i) => {
    const p = db.prepare(`SELECT p.existencias, p.costo, p.precio, COALESCE(p.margen, c.margen, ?) AS margen, COALESCE(t.se_vende, 1) AS seVende
      FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN tipos_producto t ON t.id = p.tipo_id WHERE p.id = ?`)
      .get(general, l.productoId) as { existencias: number; costo: number; precio: number; margen: number; seVende: number }
    const antes = estado.get(l.productoId) ?? { stock: p.existencias, costo: p.costo }
    const costoNuevo = promedioPonderado(antes.stock, antes.costo, l.cantidad, calc.lineas[i].costoUnitario)
    estado.set(l.productoId, { stock: Math.max(0, antes.stock) + l.cantidad, costo: costoNuevo })
    return {
      productoId: l.productoId, producto: l.producto, unidad: l.unidad, seVende: !!p.seVende, cantidad: l.cantidad,
      costoUnitario: calc.lineas[i].costoUnitario, stockActual: antes.stock, costoActual: antes.costo, costoNuevo,
      margen: p.margen, precioActual: p.precio, precioSugerido: precioSugerido(costoNuevo, p.margen)
    }
  })
  return { ivaNoDescontable: noDesc, lineas }
}

/**
 * Confirma la factura: suma el stock una sola vez, actualiza el costo con promedio ponderado, deja la compra en el kárdex
 * y, si se mandan, aplica los precios de venta elegidos. Todo o nada.
 */
export function confirmarFactura(db: Database.Database, empresaId: number, usuarioId: number, id: number, precios: { productoId: number; precio: number }[] = []): FacturaCompra {
  return db.transaction(() => {
    const f = obtenerFactura(db, empresaId, id)
    if (f.estado !== 'borrador') throw new Error(f.estado === 'confirmada' ? 'Esta factura ya fue confirmada: el stock ya se sumó.' : 'Esta factura está anulada.')
    if (!f.numero.trim()) throw new Error('Escribe el número de la factura antes de confirmarla.')
    if (!f.lineas.length) throw new Error('La factura no tiene productos.')
    exigirNumeroUnico(db, empresaId, f.proveedorId, f.numero, f.id)
    const noDesc = ivaNoDescontable(db, empresaId)
    const calc = calcularFactura(f.lineas, { ...f, ivaNoDescontable: noDesc })
    const lineasDb = db.prepare('SELECT id FROM detalle_factura WHERE factura_id = ? ORDER BY id').all(id) as { id: number }[]
    const nota = `Factura ${f.numero} · ${f.proveedor}`
    for (const [i, l] of f.lineas.entries()) {
      const p = db.prepare('SELECT existencias, costo, activo FROM productos WHERE id = ? AND empresa_id = ?').get(l.productoId, empresaId) as { existencias: number; costo: number; activo: number } | undefined
      if (!p || !p.activo) throw new Error(`${l.producto} ya no está en el catálogo.`)
      const costoUnit = calc.lineas[i].costoUnitario
      if (costoUnit <= 0) throw new Error(`El costo de ${l.producto} debe ser mayor que cero.`)
      const costoNuevo = promedioPonderado(p.existencias, p.costo, l.cantidad, costoUnit)
      db.prepare('UPDATE productos SET existencias = existencias + ?, costo = ? WHERE id = ?').run(l.cantidad, costoNuevo, l.productoId)
      db.prepare(`UPDATE detalle_factura SET parte_costos = ?, parte_iva = ?, costo_unitario = ?, stock_anterior = ?, costo_anterior = ?, costo_nuevo = ? WHERE id = ?`)
        .run(calc.lineas[i].parteCostos, calc.lineas[i].parteIva, costoUnit, p.existencias, p.costo, costoNuevo, lineasDb[i].id)
      db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
        VALUES (?, ?, 'compra', ?, ?, ?, ?)`).run(empresaId, usuarioId, l.productoId, l.cantidad, costoUnit, nota)
    }
    for (const pr of precios) {
      if (!f.lineas.some((l) => l.productoId === pr.productoId)) continue
      if (!Number.isInteger(pr.precio) || pr.precio <= 0) throw new Error('Los precios de venta deben ser mayores que cero.')
      db.prepare('UPDATE productos SET precio = ? WHERE id = ? AND empresa_id = ?').run(pr.precio, pr.productoId, empresaId)
    }
    db.prepare(`UPDATE facturas_compra SET estado = 'confirmada', iva_no_descontable = ?, subtotal = ?, total = ?, confirmada_por = ?, confirmada_en = CURRENT_TIMESTAMP
      WHERE id = ?`).run(noDesc ? 1 : 0, calc.subtotal, calc.total, usuarioId, id)
    return obtenerFactura(db, empresaId, id)
  })()
}

/**
 * Anula una factura confirmada: resta del stock lo que entró y devuelve el costo al de antes.
 * Si desde entonces no hubo más movimientos, el costo vuelve exacto; si los hubo, se deshace el promedio.
 * No se puede si ya se vendió o gastó parte de lo comprado (el stock quedaría negativo).
 */
export function anularFactura(db: Database.Database, empresaId: number, usuarioId: number, id: number, motivo: string): FacturaCompra {
  const razon = String(motivo ?? '').trim().slice(0, 300)
  if (!razon) throw new Error('Escribe por qué se anula la factura.')
  return db.transaction(() => {
    const f = obtenerFactura(db, empresaId, id)
    if (f.estado !== 'confirmada') throw new Error(f.estado === 'anulada' ? 'Esta factura ya estaba anulada.' : 'Un borrador no se anula: bórralo.')
    const nota = `Factura ${f.numero} anulada · ${razon}`
    // De la última línea a la primera, para deshacer en orden inverso.
    for (const l of [...f.lineas].reverse()) {
      const p = db.prepare('SELECT existencias, costo FROM productos WHERE id = ? AND empresa_id = ?').get(l.productoId, empresaId) as { existencias: number; costo: number }
      if (p.existencias < l.cantidad) {
        throw new Error(`No se puede anular: de ${l.producto} entraron ${l.cantidad} ${l.unidad} y hoy quedan ${p.existencias}. Registra una salida o devolución en Productos.`)
      }
      const sinCambios = l.stockAnterior !== null && l.costoAnterior !== null && p.existencias === Math.max(0, l.stockAnterior) + l.cantidad && p.costo === l.costoNuevo
      const costo = sinCambios ? l.costoAnterior! : revertirPromedio(p.existencias, p.costo, l.cantidad, l.costoUnitario)
      db.prepare('UPDATE productos SET existencias = existencias - ?, costo = ? WHERE id = ?').run(l.cantidad, costo, l.productoId)
      db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
        VALUES (?, ?, 'anulacion_compra', ?, ?, ?, ?)`).run(empresaId, usuarioId, l.productoId, -l.cantidad, l.costoUnitario, nota)
    }
    db.prepare(`UPDATE facturas_compra SET estado = 'anulada', anulada_por = ?, anulada_en = CURRENT_TIMESTAMP, motivo_anulacion = ? WHERE id = ?`).run(usuarioId, razon, id)
    return obtenerFactura(db, empresaId, id)
  })()
}

/** Totales de compras confirmadas por fecha (para Informes). */
export function comprasConfirmadas(db: Database.Database, empresaId: number, desde: string, hasta: string): { fecha: string; proveedor: string; total: number; iva: number }[] {
  return db.prepare(`SELECT f.fecha, p.nombre AS proveedor, f.total, f.iva FROM facturas_compra f JOIN proveedores p ON p.id = f.proveedor_id
    WHERE f.empresa_id = ? AND f.estado = 'confirmada' AND f.fecha >= ? AND f.fecha <= ? ORDER BY f.fecha`).all(empresaId, desde, hasta) as { fecha: string; proveedor: string; total: number; iva: number }[]
}
