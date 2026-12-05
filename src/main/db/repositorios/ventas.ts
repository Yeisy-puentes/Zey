// Cobro de una venta: todo ocurre dentro de una sola transacción SQLite.
// Los precios, los costos y el stock se leen de la base (no se confía en lo que manda la pantalla).
// Cada línea (producto, fragancia preparada o combo/regalo) se convierte en "componentes": lo que sale del inventario,
// con su costo. Se validan todos juntos (aunque el mismo producto aparezca en varias líneas) y se guardan con la venta.
import type Database from 'better-sqlite3'
import type { CotizacionCombo, DatosCobro, EleccionFragancia, LineaCobro, ResultadoCobro, VentaDetalle } from '@compartido/tipos'
import { costoFragancia, mlEsencia, precioFragancia } from '@compartido/reglas/fragancias'
import { leerConfiguracion } from './configuracion'
import { exigirFragancias } from './inventario'

const MEDIOS = ['Efectivo', 'Tarjeta', 'Nequi']

/** Lo que sale del inventario por una línea, ya multiplicado por la cantidad de la línea. */
interface Componente {
  productoId: number
  cantidad: number
  costoUnitario: number
  esenciaId?: number
  frascoId?: number
  descripcion: string
}

interface FilaDetalle {
  tipo: 'producto' | 'fragancia' | 'promocion'
  productoId?: number
  promocionId?: number
  esenciaId?: number
  porcentaje?: number
  tamanoMl?: number
  frascoId?: number
  esenciaMl?: number
  descripcion: string
  cantidad: number
  precioUnitario: number
  /** Costo por unidad en el momento de la venta (para el informe de utilidad). */
  costoUnitario: number
  /** true = regalo: sus salidas quedan en el kárdex como "regalo". */
  regalo: boolean
  componentes: Componente[]
}

/** Resuelve una fragancia preparada: esencia, frasco y tamaño, con porcentaje o ml directos. */
function resolverFragancia(db: Database.Database, E: number, costoAlcohol: number,
  f: { esenciaId: number; frascoId: number; tamanoId: number; porcentajeId?: number | null; ml?: number | null }) {
  const e = db.prepare('SELECT e.id, e.nombre, p.costo AS costoMl, e.producto_id AS productoId FROM esencias e JOIN productos p ON p.id = e.producto_id WHERE e.id = ? AND e.empresa_id = ? AND p.activo = 1').get(f.esenciaId, E) as { id: number; nombre: string; costoMl: number; productoId: number } | undefined
  const t = db.prepare('SELECT id, ml FROM tamanos WHERE id = ? AND empresa_id = ?').get(f.tamanoId, E) as { id: number; ml: number } | undefined
  const fr = db.prepare('SELECT f.id, f.nombre, f.valor_extra AS extra, p.costo, f.producto_id AS productoId FROM frascos f JOIN productos p ON p.id = f.producto_id WHERE f.id = ? AND f.empresa_id = ? AND p.activo = 1').get(f.frascoId, E) as { id: number; nombre: string; extra: number; costo: number; productoId: number } | undefined
  if (!e || !t || !fr) throw new Error('Una fragancia tiene datos que ya no existen (esencia, tamaño o frasco).')
  let porcentaje: number | null = null
  let porcentajeId: number | null = null
  let ml: number
  if (f.porcentajeId) {
    const pc = db.prepare('SELECT id, valor FROM porcentajes WHERE id = ? AND empresa_id = ?').get(f.porcentajeId, E) as { id: number; valor: number } | undefined
    if (!pc) throw new Error('Ese porcentaje de esencia ya no existe.')
    porcentaje = pc.valor; porcentajeId = pc.id
    ml = mlEsencia(t.ml, pc.valor)
  } else {
    ml = Number(f.ml)
    if (!Number.isInteger(ml) || ml <= 0) throw new Error(`Elige el porcentaje o los ml de esencia de ${e.nombre}.`)
    if (ml > t.ml) throw new Error(`Los ml de esencia (${ml}) no pueden ser más que el tamaño del frasco (${t.ml} ml).`)
  }
  const costo = ml * e.costoMl + (t.ml - ml) * costoAlcohol + fr.costo
  const etiqueta = porcentaje !== null ? `${porcentaje}%` : `${ml} ml de esencia`
  return { e, t, fr, ml, porcentaje, porcentajeId, costo, descripcion: `${e.nombre} ${etiqueta} · ${t.ml} ml · ${fr.nombre}` }
}

/**
 * Convierte las líneas de la bandeja en filas de detalle con sus componentes y valida que todo alcance.
 * No escribe nada: lo usan el cobro y la cotización de un combo.
 */
function prepararCobro(db: Database.Database, E: number, lineas: LineaCobro[]): FilaDetalle[] {
  const detalle: FilaDetalle[] = []
  const costoAlcohol = parseInt(leerConfiguracion(db, E, 'costo_ml_alcohol') ?? '40', 10) || 0

  for (const l of lineas) {
    if (!Number.isInteger(l.cantidad) || l.cantidad <= 0 || l.cantidad > 10000) throw new Error('Hay una cantidad no válida en la bandeja.')
    if (l.tipo === 'producto') {
      const p = db.prepare('SELECT id, nombre, precio, costo FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1').get(l.productoId, E) as { id: number; nombre: string; precio: number; costo: number } | undefined
      if (!p) throw new Error('Un producto de la bandeja ya no existe.')
      detalle.push({
        tipo: 'producto', productoId: p.id, descripcion: p.nombre, cantidad: l.cantidad, precioUnitario: p.precio, costoUnitario: p.costo, regalo: false,
        componentes: [{ productoId: p.id, cantidad: l.cantidad, costoUnitario: p.costo, descripcion: p.nombre }]
      })
    } else if (l.tipo === 'fragancia') {
      exigirFragancias(db, E)
      const r = resolverFragancia(db, E, costoAlcohol, l)
      const tabla = db.prepare('SELECT precio FROM precios_fragancia WHERE tamano_id = ? AND porcentaje_id = ?').get(r.t.id, r.porcentajeId) as { precio: number } | undefined
      if (!tabla) throw new Error(`No hay precio para ${r.t.ml} ml al ${r.porcentaje} %. Revísalo en Fragancias.`)
      detalle.push({
        tipo: 'fragancia', esenciaId: r.e.id, porcentaje: r.porcentaje ?? undefined, tamanoMl: r.t.ml, frascoId: r.fr.id, esenciaMl: r.ml,
        descripcion: r.descripcion, cantidad: l.cantidad, precioUnitario: precioFragancia(tabla.precio, r.fr.extra),
        costoUnitario: costoFragancia(r.t.ml, r.porcentaje!, r.e.costoMl, costoAlcohol, r.fr.costo), regalo: false,
        componentes: [
          { productoId: r.e.productoId, cantidad: r.ml * l.cantidad, costoUnitario: r.e.costoMl, esenciaId: r.e.id, descripcion: r.e.nombre },
          { productoId: r.fr.productoId, cantidad: l.cantidad, costoUnitario: r.fr.costo, frascoId: r.fr.id, descripcion: r.fr.nombre }
        ]
      })
    } else if (l.tipo === 'combo') {
      detalle.push(prepararCombo(db, E, costoAlcohol, l))
    } else {
      throw new Error('Hay una línea no válida en la bandeja.')
    }
  }

  // Validación de stock: todo lo que sale de cada producto, sumando todas las líneas.
  const consumo = new Map<number, number>()
  for (const d of detalle) for (const c of d.componentes) consumo.set(c.productoId, (consumo.get(c.productoId) ?? 0) + c.cantidad)
  for (const [id, n] of consumo) {
    const p = db.prepare(`SELECT p.nombre, p.existencias, COALESCE(u.abreviatura, 'und') AS unidad,
        EXISTS (SELECT 1 FROM esencias e WHERE e.producto_id = p.id) AS esEsencia, EXISTS (SELECT 1 FROM frascos f WHERE f.producto_id = p.id) AS esFrasco
      FROM productos p LEFT JOIN unidades u ON u.id = p.unidad_id WHERE p.id = ?`).get(id) as { nombre: string; existencias: number; unidad: string; esEsencia: number; esFrasco: number }
    if (p.existencias >= n) continue
    if (p.esEsencia) throw new Error(`No alcanza la esencia ${p.nombre}: quedan ${p.existencias} ml y se necesitan ${n} ml.`)
    if (p.esFrasco) throw new Error(`No quedan suficientes frascos ${p.nombre.toLowerCase()}: hay ${p.existencias}.`)
    throw new Error(`No alcanza ${p.nombre}: hay ${p.existencias} ${p.unidad} y se necesitan ${n}.`)
  }
  return detalle
}

/** Un combo, promoción o regalo: sus productos fijos y las fragancias elegidas al vender. */
function prepararCombo(db: Database.Database, E: number, costoAlcohol: number, l: Extract<LineaCobro, { tipo: 'combo' }>): FilaDetalle {
  const promo = db.prepare('SELECT id, tipo, nombre, COALESCE(precio, 0) AS precio FROM promociones WHERE id = ? AND empresa_id = ? AND activa = 1').get(l.promocionId, E) as { id: number; tipo: string; nombre: string; precio: number } | undefined
  if (!promo) throw new Error('Esa promoción ya no está activa.')
  const items = db.prepare('SELECT id, tipo, producto_id AS productoId, cantidad, tamano_ml AS tamanoMl, nombre FROM combo_items WHERE promocion_id = ? ORDER BY orden, id')
    .all(promo.id) as { id: number; tipo: 'producto' | 'fragancia'; productoId: number | null; cantidad: number; tamanoMl: number | null; nombre: string }[]
  if (!items.length) throw new Error(`${promo.nombre} no tiene productos: ármala en Ajustes · Catálogo antes de venderla.`)
  if (items.some((i) => i.tipo === 'fragancia')) exigirFragancias(db, E)
  const elecciones = new Map<number, EleccionFragancia>((Array.isArray(l.fragancias) ? l.fragancias : []).map((f) => [f.itemId, f]))

  const componentes: Componente[] = []
  const partes: string[] = []
  let costoCombo = 0
  for (const it of items) {
    if (it.tipo === 'producto') {
      const p = db.prepare('SELECT id, nombre, costo FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1').get(it.productoId, E) as { id: number; nombre: string; costo: number } | undefined
      if (!p) throw new Error(`Un producto de ${promo.nombre} ya no está en el catálogo.`)
      componentes.push({ productoId: p.id, cantidad: it.cantidad * l.cantidad, costoUnitario: p.costo, descripcion: p.nombre })
      costoCombo += it.cantidad * p.costo
      partes.push(it.cantidad > 1 ? `${it.cantidad} × ${p.nombre}` : p.nombre)
    } else {
      const el = elecciones.get(it.id)
      if (!el) throw new Error(`Elige el olor, el frasco y el porcentaje de “${it.nombre}” en ${promo.nombre}.`)
      const r = resolverFragancia(db, E, costoAlcohol, el)
      if (it.tamanoMl && r.t.ml !== it.tamanoMl) throw new Error(`“${it.nombre}” es de ${it.tamanoMl} ml.`)
      const n = it.cantidad * l.cantidad
      componentes.push(
        { productoId: r.e.productoId, cantidad: r.ml * n, costoUnitario: r.e.costoMl, esenciaId: r.e.id, descripcion: r.e.nombre },
        { productoId: r.fr.productoId, cantidad: n, costoUnitario: r.fr.costo, frascoId: r.fr.id, descripcion: r.fr.nombre }
      )
      costoCombo += it.cantidad * r.costo
      partes.push(it.cantidad > 1 ? `${it.cantidad} × ${r.descripcion}` : r.descripcion)
    }
  }
  const regalo = promo.tipo === 'Regalo' || promo.precio === 0
  return {
    tipo: 'promocion', promocionId: promo.id, descripcion: `${regalo ? 'Regalo' : promo.tipo} ${promo.nombre}: ${partes.join(' + ')}`,
    cantidad: l.cantidad, precioUnitario: promo.precio, costoUnitario: costoCombo, regalo, componentes
  }
}

/**
 * Cotiza un combo antes de agregarlo: costo total, utilidad y qué se descontará.
 * `resto` son las demás líneas de la bandeja, para validar que alcance todo junto.
 */
export function cotizarCombo(db: Database.Database, empresaId: number, combo: LineaCobro, resto: LineaCobro[] = []): CotizacionCombo {
  if (combo.tipo !== 'combo') throw new Error('Eso no es un combo.')
  const detalle = prepararCobro(db, empresaId, [...(Array.isArray(resto) ? resto : []), combo])
  const d = detalle[detalle.length - 1]
  const precio = d.precioUnitario * d.cantidad
  const costo = d.costoUnitario * d.cantidad
  return {
    precio, costo, utilidad: precio - costo,
    descuentos: d.componentes.map((c) => {
      const u = db.prepare("SELECT COALESCE(u.abreviatura, 'und') AS unidad FROM productos p LEFT JOIN unidades u ON u.id = p.unidad_id WHERE p.id = ?").get(c.productoId) as { unidad: string }
      return { producto: c.descripcion, cantidad: c.cantidad, unidad: u.unidad, costo: c.cantidad * c.costoUnitario }
    })
  }
}

export function cobrarVenta(db: Database.Database, empresaId: number, usuarioId: number, datos: DatosCobro): ResultadoCobro {
  if (!MEDIOS.includes(datos.medioPago)) throw new Error('Elige un medio de pago.')
  if (!Array.isArray(datos.lineas) || !datos.lineas.length) throw new Error('La bandeja está vacía.')

  return db.transaction((): ResultadoCobro => {
    const detalle = prepararCobro(db, empresaId, datos.lineas)
    const total = detalle.reduce((a, d) => a + d.cantidad * d.precioUnitario, 0)
    const ventaId = Number(db.prepare('INSERT INTO ventas (empresa_id, usuario_id, medio_pago, total) VALUES (?, ?, ?, ?)')
      .run(empresaId, usuarioId, datos.medioPago, total).lastInsertRowid)

    const insDet = db.prepare(`INSERT INTO detalle_venta (venta_id, tipo, producto_id, promocion_id, esencia_id, porcentaje, tamano_ml, frasco_id,
      esencia_ml_usada, descripcion, cantidad, precio_unitario, costo_unitario) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const insComp = db.prepare(`INSERT INTO venta_componentes (detalle_id, producto_id, cantidad, costo_unitario, esencia_id, frasco_id, descripcion)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const insMov = db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, costo_unitario, nota)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const bajar = db.prepare('UPDATE productos SET existencias = existencias - ? WHERE id = ?')
    const descuentos: string[] = []

    for (const d of detalle) {
      const detalleId = Number(insDet.run(ventaId, d.tipo, d.productoId ?? null, d.promocionId ?? null, d.esenciaId ?? null, d.porcentaje ?? null, d.tamanoMl ?? null,
        d.frascoId ?? null, d.esenciaMl ?? null, d.descripcion, d.cantidad, d.precioUnitario, d.costoUnitario).lastInsertRowid)
      const nota = d.tipo === 'promocion' ? `Venta #${ventaId} · ${d.descripcion.split(':')[0]}` : `Venta #${ventaId}`
      for (const c of d.componentes) {
        insComp.run(detalleId, c.productoId, c.cantidad, c.costoUnitario, c.esenciaId ?? null, c.frascoId ?? null, c.descripcion)
        bajar.run(c.cantidad, c.productoId)
        insMov.run(empresaId, usuarioId, d.regalo ? 'regalo' : 'venta', c.productoId, c.esenciaId ?? null, c.frascoId ?? null, -c.cantidad, c.costoUnitario, nota)
      }
      if (d.tipo !== 'producto') {
        const esencias = d.componentes.filter((c) => c.esenciaId).map((c) => `${c.cantidad} ml de ${c.descripcion}`)
        const frascos = d.componentes.filter((c) => c.frascoId).map((c) => `${c.cantidad} ${c.cantidad > 1 ? 'frascos' : 'frasco'} ${c.descripcion.toLowerCase()}`)
        const otros = d.componentes.filter((c) => !c.esenciaId && !c.frascoId).map((c) => `${c.cantidad} × ${c.descripcion}`)
        descuentos.push(`Se descontaron ${[...esencias, ...frascos, ...otros].join(', ')}`.replace(/, ([^,]*)$/, ' y $1'))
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
    const lineas = db.prepare(`SELECT d.tipo, d.producto_id AS productoId, d.esencia_id AS esenciaId, d.frasco_id AS frascoId, d.esencia_ml_usada AS ml, d.cantidad,
        e.producto_id AS esenciaProductoId, f.producto_id AS frascoProductoId
      FROM detalle_venta d LEFT JOIN esencias e ON e.id = d.esencia_id LEFT JOIN frascos f ON f.id = d.frasco_id WHERE d.venta_id = ?`)
      .all(id) as { tipo: string; productoId: number | null; esenciaId: number | null; frascoId: number | null; ml: number | null; cantidad: number; esenciaProductoId: number | null; frascoProductoId: number | null }[]
    const mov = db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, esencia_id, frasco_id, cantidad, costo_unitario, nota)
      VALUES (?, ?, 'devolucion', ?, ?, ?, ?, (SELECT costo FROM productos WHERE id = ?), ?)`)
    const subir = db.prepare('UPDATE productos SET existencias = existencias + ? WHERE id = ? AND empresa_id = ?')
    const nota = `Venta #${id} anulada`
    const componentes = db.prepare(`SELECT c.producto_id AS productoId, c.cantidad, c.esencia_id AS esenciaId, c.frasco_id AS frascoId
      FROM venta_componentes c JOIN detalle_venta d ON d.id = c.detalle_id WHERE d.venta_id = ?`).all(id) as { productoId: number; cantidad: number; esenciaId: number | null; frascoId: number | null }[]
    // Ventas nuevas: se devuelve exactamente lo que se descontó (incluye combos y regalos).
    if (componentes.length) {
      for (const c of componentes) {
        subir.run(c.cantidad, c.productoId, empresaId)
        mov.run(empresaId, usuarioId, c.productoId, c.esenciaId, c.frascoId, c.cantidad, c.productoId, nota)
      }
      db.prepare('UPDATE ventas SET anulada = 1 WHERE id = ?').run(id)
      return
    }
    // Ventas anteriores a la etapa de combos: se reconstruye desde el detalle.
    for (const l of lineas) {
      if (l.productoId) {
        subir.run(l.cantidad, l.productoId, empresaId)
        mov.run(empresaId, usuarioId, l.productoId, null, null, l.cantidad, l.productoId, nota)
      }
      if (l.esenciaProductoId && l.ml) {
        subir.run(l.ml * l.cantidad, l.esenciaProductoId, empresaId)
        mov.run(empresaId, usuarioId, l.esenciaProductoId, l.esenciaId, null, l.ml * l.cantidad, l.esenciaProductoId, nota)
      }
      if (l.frascoProductoId) {
        subir.run(l.cantidad, l.frascoProductoId, empresaId)
        mov.run(empresaId, usuarioId, l.frascoProductoId, null, l.frascoId, l.cantidad, l.frascoProductoId, nota)
      }
    }
    db.prepare('UPDATE ventas SET anulada = 1 WHERE id = ?').run(id)
  })()
  return obtenerVenta(db, empresaId, id)
}
