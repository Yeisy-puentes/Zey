// Cobro de una venta: todo ocurre dentro de una sola transacción SQLite.
// Los precios y el stock se leen de la base (no se confía en lo que manda la pantalla).
import type Database from 'better-sqlite3'
import type { DatosCobro, ResultadoCobro, VentaDetalle } from '@compartido/tipos'
import { costoFragancia, mlEsencia, precioFragancia } from '@compartido/reglas/fragancias'
import { leerConfiguracion } from './configuracion'

const MEDIOS = ['Efectivo', 'Tarjeta', 'Nequi']

interface FilaDetalle {
  tipo: 'producto' | 'fragancia'
  productoId?: number
  esenciaId?: number
  porcentaje?: number
  tamanoMl?: number
  frascoId?: number
  esenciaMl?: number
  descripcion: string
  cantidad: number
  precioUnitario: number
  /** Costo en el momento de la venta (para el informe de utilidad). */
  costoUnitario: number
}

export function cobrarVenta(db: Database.Database, empresaId: number, usuarioId: number, datos: DatosCobro): ResultadoCobro {
  if (!MEDIOS.includes(datos.medioPago)) throw new Error('Elige un medio de pago.')
  if (!datos.lineas.length) throw new Error('La bandeja está vacía.')

  return db.transaction((): ResultadoCobro => {
    const detalle: FilaDetalle[] = []
    const costoAlcohol = parseInt(leerConfiguracion(db, empresaId, 'costo_ml_alcohol') ?? '40', 10) || 0
    // Totales por recurso, para validar aunque el mismo producto/esencia aparezca en varias líneas.
    const unidades = new Map<number, number>()
    const ml = new Map<number, number>()
    const frascos = new Map<number, number>()
    const suma = (m: Map<number, number>, k: number, v: number): void => { m.set(k, (m.get(k) ?? 0) + v) }

    for (const l of datos.lineas) {
      if (!Number.isInteger(l.cantidad) || l.cantidad <= 0) throw new Error('Hay una cantidad no válida en la bandeja.')
      if (l.tipo === 'producto') {
        const p = db.prepare('SELECT id, nombre, precio, costo FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1').get(l.productoId, empresaId) as { id: number; nombre: string; precio: number; costo: number } | undefined
        if (!p) throw new Error('Un producto de la bandeja ya no existe.')
        suma(unidades, p.id, l.cantidad)
        detalle.push({ tipo: 'producto', productoId: p.id, descripcion: p.nombre, cantidad: l.cantidad, precioUnitario: p.precio, costoUnitario: p.costo })
      } else {
        const e = db.prepare('SELECT id, nombre, costo_por_ml AS costoMl FROM esencias WHERE id = ? AND empresa_id = ?').get(l.esenciaId, empresaId) as { id: number; nombre: string; costoMl: number } | undefined
        const pc = db.prepare('SELECT id, valor FROM porcentajes WHERE id = ? AND empresa_id = ?').get(l.porcentajeId, empresaId) as { id: number; valor: number } | undefined
        const t = db.prepare('SELECT id, ml FROM tamanos WHERE id = ? AND empresa_id = ?').get(l.tamanoId, empresaId) as { id: number; ml: number } | undefined
        const f = db.prepare('SELECT id, nombre, valor_extra AS extra, costo FROM frascos WHERE id = ? AND empresa_id = ?').get(l.frascoId, empresaId) as { id: number; nombre: string; extra: number; costo: number } | undefined
        if (!e || !pc || !t || !f) throw new Error('Una fragancia de la bandeja tiene datos que ya no existen.')
        const tabla = db.prepare('SELECT precio FROM precios_fragancia WHERE tamano_id = ? AND porcentaje_id = ?').get(t.id, pc.id) as { precio: number } | undefined
        if (!tabla) throw new Error(`No hay precio para ${t.ml} ml al ${pc.valor} %. Revísalo en Fragancias.`)
        const usa = mlEsencia(t.ml, pc.valor)
        suma(ml, e.id, usa * l.cantidad)
        suma(frascos, f.id, l.cantidad)
        detalle.push({
          tipo: 'fragancia', esenciaId: e.id, porcentaje: pc.valor, tamanoMl: t.ml, frascoId: f.id, esenciaMl: usa,
          descripcion: `${e.nombre} ${pc.valor}% · ${t.ml} ml · ${f.nombre}`, cantidad: l.cantidad,
          precioUnitario: precioFragancia(tabla.precio, f.extra),
          costoUnitario: costoFragancia(t.ml, pc.valor, e.costoMl, costoAlcohol, f.costo)
        })
      }
    }

    // Validación de stock
    for (const [id, n] of unidades) {
      const p = db.prepare('SELECT nombre, existencias FROM productos WHERE id = ?').get(id) as { nombre: string; existencias: number }
      if (p.existencias < n) throw new Error(`No alcanza ${p.nombre}: hay ${p.existencias} y se quieren vender ${n}.`)
    }
    for (const [id, n] of ml) {
      const e = db.prepare('SELECT nombre, ml_en_bodega AS ml FROM esencias WHERE id = ?').get(id) as { nombre: string; ml: number }
      if (e.ml < n) throw new Error(`No alcanza la esencia ${e.nombre}: quedan ${e.ml} ml y se necesitan ${n} ml.`)
    }
    for (const [id, n] of frascos) {
      const f = db.prepare('SELECT nombre, stock FROM frascos WHERE id = ?').get(id) as { nombre: string; stock: number }
      if (f.stock < n) throw new Error(`No quedan suficientes frascos ${f.nombre.toLowerCase()}: hay ${f.stock}.`)
    }

    const total = detalle.reduce((a, d) => a + d.cantidad * d.precioUnitario, 0)
    const ventaId = Number(db.prepare('INSERT INTO ventas (empresa_id, usuario_id, medio_pago, total) VALUES (?, ?, ?, ?)')
      .run(empresaId, usuarioId, datos.medioPago, total).lastInsertRowid)

    const insDet = db.prepare(`INSERT INTO detalle_venta (venta_id, tipo, producto_id, esencia_id, porcentaje, tamano_ml, frasco_id,
      esencia_ml_usada, descripcion, cantidad, precio_unitario, costo_unitario) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const insMov = db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, nota)
      VALUES (?, ?, 'venta', ?, ?, ?, ?, ?)`)
    const nota = `Venta #${ventaId}`
    const descuentos: string[] = []

    for (const d of detalle) {
      insDet.run(ventaId, d.tipo, d.productoId ?? null, d.esenciaId ?? null, d.porcentaje ?? null, d.tamanoMl ?? null,
        d.frascoId ?? null, d.esenciaMl ?? null, d.descripcion, d.cantidad, d.precioUnitario, d.costoUnitario)
      if (d.tipo === 'producto') {
        db.prepare('UPDATE productos SET existencias = existencias - ? WHERE id = ?').run(d.cantidad, d.productoId)
        insMov.run(empresaId, usuarioId, d.productoId, null, null, -d.cantidad, nota)
      } else {
        const mlTotal = (d.esenciaMl ?? 0) * d.cantidad
        db.prepare('UPDATE esencias SET ml_en_bodega = ml_en_bodega - ? WHERE id = ?').run(mlTotal, d.esenciaId)
        db.prepare('UPDATE frascos SET stock = stock - ? WHERE id = ?').run(d.cantidad, d.frascoId)
        insMov.run(empresaId, usuarioId, null, d.esenciaId, null, -mlTotal, nota)
        insMov.run(empresaId, usuarioId, null, null, d.frascoId, -d.cantidad, nota)
        const e = db.prepare('SELECT nombre FROM esencias WHERE id = ?').get(d.esenciaId) as { nombre: string }
        const f = db.prepare('SELECT nombre FROM frascos WHERE id = ?').get(d.frascoId) as { nombre: string }
        descuentos.push(`Se descontaron ${mlTotal} ml de ${e.nombre} y ${d.cantidad} ${d.cantidad > 1 ? 'frascos' : 'frasco'} ${f.nombre.toLowerCase()}`)
      }
    }
    return { ventaId, total, medioPago: datos.medioPago, descuentos }
  })()
}

// ── Ventas del día, recibo y anulación ──

export function obtenerVenta(db: Database.Database, empresaId: number, id: number): VentaDetalle {
  const v = db.prepare(`SELECT v.id, v.fecha, v.total, v.medio_pago AS medioPago, COALESCE(u.nombre, '') AS vendedor, v.anulada
    FROM ventas v LEFT JOIN usuarios u ON u.id = v.usuario_id WHERE v.id = ? AND v.empresa_id = ?`).get(id, empresaId) as (Omit<VentaDetalle, 'anulada' | 'lineas'> & { anulada: number }) | undefined
  if (!v) throw new Error('Esa venta no existe.')
  const lineas = db.prepare(`SELECT COALESCE(d.descripcion, p.nombre, 'Artículo') AS descripcion, d.cantidad, d.precio_unitario AS precioUnitario
    FROM detalle_venta d LEFT JOIN productos p ON p.id = d.producto_id WHERE d.venta_id = ? ORDER BY d.id`).all(id) as VentaDetalle['lineas']
  return { ...v, anulada: !!v.anulada, lineas }
}

/** Ventas de hoy (hora local), de la más reciente a la más antigua. */
export function ventasDeHoy(db: Database.Database, empresaId: number): VentaDetalle[] {
  const inicio = new Date()
  inicio.setHours(0, 0, 0, 0)
  const ids = db.prepare('SELECT id FROM ventas WHERE empresa_id = ? AND fecha >= ? ORDER BY id DESC LIMIT 200')
    .all(empresaId, inicio.toISOString().slice(0, 19).replace('T', ' ')) as { id: number }[]
  return ids.map((f) => obtenerVenta(db, empresaId, f.id))
}

/**
 * Anula una venta: devuelve al inventario los productos, los ml de esencia y los frascos (con su movimiento de devolución)
 * y la venta deja de contar en informes y comisiones. No se borra: queda marcada como anulada.
 */
export function anularVenta(db: Database.Database, empresaId: number, usuarioId: number, id: number): VentaDetalle {
  db.transaction(() => {
    const v = db.prepare('SELECT anulada FROM ventas WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { anulada: number } | undefined
    if (!v) throw new Error('Esa venta no existe.')
    if (v.anulada) throw new Error('Esa venta ya estaba anulada.')
    const lineas = db.prepare('SELECT tipo, producto_id AS productoId, esencia_id AS esenciaId, frasco_id AS frascoId, esencia_ml_usada AS ml, cantidad FROM detalle_venta WHERE venta_id = ?')
      .all(id) as { tipo: string; productoId: number | null; esenciaId: number | null; frascoId: number | null; ml: number | null; cantidad: number }[]
    const mov = db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, nota)
      VALUES (?, ?, 'devolucion', ?, ?, ?, ?, ?)`)
    const nota = `Venta #${id} anulada`
    for (const l of lineas) {
      if (l.productoId) {
        db.prepare('UPDATE productos SET existencias = existencias + ? WHERE id = ? AND empresa_id = ?').run(l.cantidad, l.productoId, empresaId)
        mov.run(empresaId, usuarioId, l.productoId, null, null, l.cantidad, nota)
      }
      if (l.esenciaId && l.ml) {
        db.prepare('UPDATE esencias SET ml_en_bodega = ml_en_bodega + ? WHERE id = ? AND empresa_id = ?').run(l.ml * l.cantidad, l.esenciaId, empresaId)
        mov.run(empresaId, usuarioId, null, l.esenciaId, null, l.ml * l.cantidad, nota)
      }
      if (l.frascoId) {
        db.prepare('UPDATE frascos SET stock = stock + ? WHERE id = ? AND empresa_id = ?').run(l.cantidad, l.frascoId, empresaId)
        mov.run(empresaId, usuarioId, null, null, l.frascoId, l.cantidad, nota)
      }
    }
    db.prepare('UPDATE ventas SET anulada = 1 WHERE id = ?').run(id)
  })()
  return obtenerVenta(db, empresaId, id)
}
