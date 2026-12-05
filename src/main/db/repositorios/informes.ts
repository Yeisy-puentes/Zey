// Informes: 10 tipos por período (Hoy, Semana, Mes, Año), con ventas por categoría, más vendidos, frases de análisis
// y tablas de detalle (compras por proveedor, utilidad por producto/combo y por venta, bajo el mínimo, IVA).
import type Database from 'better-sqlite3'
import type { Informe, PeriodoInforme, PuntoInforme, TablaInforme, TipoInforme } from '@compartido/tipos'
import { MESES_TEXTO, aTextoSqlite, deTextoSqlite, indiceEnPeriodo, rangoPeriodo, variacion } from '@compartido/reglas/periodos'
import { estadoStock } from '@compartido/reglas/stock'
import { TITULOS } from '@compartido/informes'
import { ivaIncluido, utilidad as margenDe } from '@compartido/reglas/costos'
import { SE_VENDE } from './inventario'
import { leerConfiguracion } from './configuracion'

const TIPOS = Object.keys(TITULOS) as TipoInforme[]
const PERIODOS: PeriodoInforme[] = ['hoy', 'semana', 'mes', 'ano']
const COLOR_FRAGANCIAS = '#C9C4E6'

interface Linea {
  ventaId: number
  fecha: string
  usuarioId: number | null
  tipo: string
  productoId: number | null
  esencia: string | null
  promocion: string | null
  nombre: string
  categoria: string
  color: string
  cantidad: number
  precio: number
  costo: number
}

function lineasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): Linea[] {
  return db.prepare(`SELECT v.id AS ventaId, v.fecha, v.usuario_id AS usuarioId, d.tipo, d.producto_id AS productoId, e.nombre AS esencia, pr.nombre AS promocion,
      COALESCE(p.nombre, d.descripcion, 'Artículo') AS nombre,
      CASE WHEN d.tipo = 'fragancia' THEN 'Fragancias preparadas' ELSE COALESCE(c.nombre, 'Sin categoría') END AS categoria,
      CASE WHEN d.tipo = 'fragancia' THEN '${COLOR_FRAGANCIAS}' ELSE COALESCE(c.color, '#C9C4E6') END AS color,
      d.cantidad, d.precio_unitario AS precio, COALESCE(d.costo_unitario, p.costo, 0) AS costo
    FROM detalle_venta d JOIN ventas v ON v.id = d.venta_id
    LEFT JOIN productos p ON p.id = d.producto_id LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN esencias e ON e.id = d.esencia_id
    LEFT JOIN promociones pr ON pr.id = d.promocion_id
    WHERE v.empresa_id = ? AND v.anulada = 0 AND v.fecha >= ? AND v.fecha < ? ORDER BY v.id`).all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as Linea[]
}

function ventasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): { total: number; fecha: string; usuarioId: number | null }[] {
  return db.prepare('SELECT total, fecha, usuario_id AS usuarioId FROM ventas WHERE empresa_id = ? AND anulada = 0 AND fecha >= ? AND fecha < ?')
    .all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as { total: number; fecha: string; usuarioId: number | null }[]
}

interface FacturaInforme { id: number; fecha: string; numero: string; proveedor: string; subtotal: number; flete: number; otros: number; iva: number; ivaNoDescontable: number; total: number; momento: Date }

/** Facturas confirmadas del período. La fecha de la factura se toma al mediodía local para que caiga en el día correcto. */
export function facturasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): FacturaInforme[] {
  return (db.prepare(`SELECT f.id, f.fecha, f.numero, COALESCE(p.nombre, 'Sin proveedor') AS proveedor, f.subtotal, f.flete, f.otros_costos AS otros,
      f.iva, f.iva_no_descontable AS ivaNoDescontable, f.total
    FROM facturas_compra f LEFT JOIN proveedores p ON p.id = f.proveedor_id
    WHERE f.empresa_id = ? AND f.estado = 'confirmada' ORDER BY f.fecha, f.id`).all(E) as Omit<FacturaInforme, 'momento'>[])
    .map((f) => { const [a, m, d] = f.fecha.split('-').map(Number); return { ...f, momento: new Date(a, m - 1, d, 12) } })
    .filter((f) => f.momento >= desde && f.momento < hasta)
}

/** Órdenes antiguas ya recibidas que no pasaron por factura (antes de existir las facturas). */
function ordenesSinFactura(db: Database.Database, E: number, desde: Date, hasta: Date): { total: number; fecha: string; proveedor: string; codigo: string }[] {
  return db.prepare(`SELECT COALESCE(o.total, 0) AS total, o.fecha, COALESCE(p.nombre, 'Sin proveedor') AS proveedor, COALESCE(o.codigo, '') AS codigo
      FROM ordenes_compra o LEFT JOIN proveedores p ON p.id = o.proveedor_id
      WHERE o.empresa_id = ? AND o.estado = 'Recibida' AND o.factura_id IS NULL AND o.fecha >= ? AND o.fecha < ?`)
    .all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as { total: number; fecha: string; proveedor: string; codigo: string }[]
}

/** Compras del período: facturas confirmadas y órdenes antiguas ya recibidas que no pasaron por factura. */
function comprasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): { total: number; fecha: string }[] {
  return [
    ...facturasEntre(db, E, desde, hasta).map((f) => ({ total: f.total, fecha: aTextoSqlite(f.momento) })),
    ...ordenesSinFactura(db, E, desde, hasta)
  ]
}

/** Porcentaje de IVA de las ventas (los precios lo traen incluido). 0 = no responsable de IVA. */
export function ivaVentas(db: Database.Database, E: number): number {
  const v = Number(leerConfiguracion(db, E, 'iva_ventas') ?? '0')
  return Number.isFinite(v) && v > 0 && v < 100 ? v : 0
}

const fechaCorta = (texto: string): string => deTextoSqlite(texto).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
const fechaFactura = (f: { momento: Date }): string => f.momento.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

/** Nombre con el que se agrupa una línea en la utilidad: el producto, el combo o la fragancia por esencia. */
export const nombreUtilidad = (l: Pick<Linea, 'tipo' | 'esencia' | 'promocion' | 'nombre'>): string =>
  l.tipo === 'promocion' ? (l.promocion ?? l.nombre.split(':')[0]) : l.tipo === 'fragancia' ? `Fragancia ${l.esencia ?? ''}`.trim() : l.nombre

const TIPO_LINEA: Record<string, string> = { producto: 'Producto', fragancia: 'Fragancia preparada', promocion: 'Combo o promoción' }

/** Utilidad agrupada por producto, combo o fragancia (de mayor a menor utilidad). */
export function utilidadPorArticulo(lineas: Linea[]): TablaInforme {
  const m = new Map<string, { tipo: string; unidades: number; ventas: number; costo: number }>()
  for (const l of lineas) {
    const k = nombreUtilidad(l)
    const x = m.get(k) ?? { tipo: TIPO_LINEA[l.tipo] ?? 'Producto', unidades: 0, ventas: 0, costo: 0 }
    x.unidades += l.cantidad
    x.ventas += l.precio * l.cantidad
    x.costo += l.costo * l.cantidad
    m.set(k, x)
  }
  const filas = [...m.entries()].map(([nombre, x]) => ({ nombre, ...x, utilidad: x.ventas - x.costo })).sort((a, b) => b.utilidad - a.utilidad)
  const t = filas.reduce((a, f) => ({ unidades: a.unidades + f.unidades, ventas: a.ventas + f.ventas, costo: a.costo + f.costo }), { unidades: 0, ventas: 0, costo: 0 })
  return {
    titulo: 'Utilidad por producto o combo',
    columnas: [
      { nombre: 'Producto o combo', formato: 'texto' }, { nombre: 'Tipo', formato: 'texto' }, { nombre: 'Unidades', formato: 'numero' },
      { nombre: 'Ventas', formato: 'pesos' }, { nombre: 'Costo', formato: 'pesos' }, { nombre: 'Utilidad', formato: 'pesos' }, { nombre: 'Margen', formato: 'porcentaje' }
    ],
    filas: filas.map((f) => [f.nombre, f.tipo, f.unidades, f.ventas, f.costo, f.utilidad, margenDe(f.ventas, f.costo).margenPct]),
    total: ['Total', null, t.unidades, t.ventas, t.costo, t.ventas - t.costo, margenDe(t.ventas, t.costo).margenPct]
  }
}

const MAX_FILAS_VENTAS = 200

/** Utilidad de cada venta (las más recientes primero). */
function utilidadPorVenta(lineas: Linea[]): TablaInforme {
  const m = new Map<number, { fecha: string; ventas: number; costo: number; articulos: number }>()
  for (const l of lineas) {
    const x = m.get(l.ventaId) ?? { fecha: l.fecha, ventas: 0, costo: 0, articulos: 0 }
    x.ventas += l.precio * l.cantidad
    x.costo += l.costo * l.cantidad
    x.articulos += l.cantidad
    m.set(l.ventaId, x)
  }
  const todas = [...m.entries()].sort((a, b) => b[0] - a[0])
  return {
    titulo: 'Utilidad por venta',
    columnas: [
      { nombre: 'Venta', formato: 'texto' }, { nombre: 'Fecha', formato: 'texto' }, { nombre: 'Artículos', formato: 'numero' },
      { nombre: 'Total', formato: 'pesos' }, { nombre: 'Costo', formato: 'pesos' }, { nombre: 'Utilidad', formato: 'pesos' }, { nombre: 'Margen', formato: 'porcentaje' }
    ],
    filas: todas.slice(0, MAX_FILAS_VENTAS).map(([id, x]) => [`#${id}`, fechaCorta(x.fecha), x.articulos, x.ventas, x.costo, x.ventas - x.costo, margenDe(x.ventas, x.costo).margenPct]),
    nota: todas.length > MAX_FILAS_VENTAS ? `Se muestran las ${MAX_FILAS_VENTAS} ventas más recientes de ${todas.length}. El Excel del mes las trae todas.` : undefined
  }
}

function tablasCompras(db: Database.Database, E: number, desde: Date, hasta: Date): TablaInforme[] {
  const facturas = facturasEntre(db, E, desde, hasta)
  const ordenes = ordenesSinFactura(db, E, desde, hasta)
  const porProv = new Map<string, { facturas: number; subtotal: number; flete: number; iva: number; total: number }>()
  for (const f of facturas) {
    const x = porProv.get(f.proveedor) ?? { facturas: 0, subtotal: 0, flete: 0, iva: 0, total: 0 }
    x.facturas++; x.subtotal += f.subtotal; x.flete += f.flete + f.otros; x.iva += f.iva; x.total += f.total
    porProv.set(f.proveedor, x)
  }
  for (const o of ordenes) {
    const x = porProv.get(o.proveedor) ?? { facturas: 0, subtotal: 0, flete: 0, iva: 0, total: 0 }
    x.facturas++; x.subtotal += o.total; x.total += o.total
    porProv.set(o.proveedor, x)
  }
  const prov = [...porProv.entries()].sort((a, b) => b[1].total - a[1].total)
  const suma = (k: 'facturas' | 'subtotal' | 'flete' | 'iva' | 'total'): number => prov.reduce((a, [, x]) => a + x[k], 0)
  const detalle = [
    ...facturas.map((f) => ({ orden: f.momento.getTime(), fila: [fechaFactura(f), f.proveedor, f.numero || 'Sin número', f.subtotal, f.flete + f.otros, f.iva, f.total] })),
    ...ordenes.map((o) => ({ orden: deTextoSqlite(o.fecha).getTime(), fila: [fechaCorta(o.fecha), o.proveedor, `Orden ${o.codigo}`.trim(), o.total, 0, 0, o.total] }))
  ].sort((a, b) => a.orden - b.orden).map((x) => x.fila)
  const pesos = (nombre: string): { nombre: string; formato: 'pesos' } => ({ nombre, formato: 'pesos' })
  return [
    {
      titulo: 'Compras por proveedor',
      columnas: [{ nombre: 'Proveedor', formato: 'texto' }, { nombre: 'Facturas', formato: 'numero' }, pesos('Subtotal'), pesos('Flete y otros'), pesos('IVA'), pesos('Total')],
      filas: prov.map(([n, x]) => [n, x.facturas, x.subtotal, x.flete, x.iva, x.total]),
      total: ['Total', suma('facturas'), suma('subtotal'), suma('flete'), suma('iva'), suma('total')]
    },
    {
      titulo: 'Compras por fecha',
      columnas: [{ nombre: 'Fecha', formato: 'texto' }, { nombre: 'Proveedor', formato: 'texto' }, { nombre: 'Factura', formato: 'texto' }, pesos('Subtotal'), pesos('Flete y otros'), pesos('IVA'), pesos('Total')],
      filas: detalle,
      total: ['Total', null, null, suma('subtotal'), suma('flete'), suma('iva'), suma('total')]
    }
  ]
}

interface FilaInventario { nombre: string; tipo: string; categoria: string; unidad: string; existencias: number; costo: number; minimo: number; seVende: number }

export function filasInventario(db: Database.Database, E: number): FilaInventario[] {
  return db.prepare(`SELECT p.nombre, COALESCE(t.nombre, 'Productos') AS tipo, COALESCE(c.nombre, '') AS categoria, COALESCE(u.abreviatura, 'und') AS unidad,
      p.existencias, p.costo, COALESCE(p.stock_minimo, 0) AS minimo, COALESCE(t.se_vende, 1) AS seVende
    FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN tipos_producto t ON t.id = p.tipo_id LEFT JOIN unidades u ON u.id = p.unidad_id
    WHERE p.empresa_id = ? AND p.activo = 1 ORDER BY tipo, p.nombre COLLATE NOCASE`).all(E) as FilaInventario[]
}

/** Productos por debajo de su mínimo (y lo que se vende y está agotado), con lo que falta y lo que cuesta reponerlo. */
export function bajoMinimo(db: Database.Database, E: number): (FilaInventario & { faltan: number; reponer: number })[] {
  return filasInventario(db, E)
    .filter((p) => (p.minimo > 0 && p.existencias < p.minimo) || (p.seVende && p.existencias <= 0))
    .map((p) => { const faltan = Math.max(0, p.minimo - Math.max(0, p.existencias)); return { ...p, faltan, reponer: faltan * p.costo } })
    .sort((a, b) => b.reponer - a.reponer || a.existencias - b.existencias)
}

/** Suma valores en las columnas del período según su fecha. */
function porColumna(periodo: PeriodoInforme, columnas: number, filas: { fecha: string; valor: number }[]): number[] {
  const r = Array.from({ length: columnas }, () => 0)
  for (const f of filas) r[indiceEnPeriodo(periodo, deTextoSqlite(f.fecha), columnas)] += f.valor
  return r
}

/** Nombre con el que se agrupa una línea en "más vendidos": las fragancias se agrupan por esencia. */
const nombreVendido = (l: Linea): string => (l.tipo === 'fragancia' ? `Fragancia ${l.esencia ?? ''}`.trim() : l.nombre)

function agrupar<T>(filas: T[], clave: (f: T) => string, valor: (f: T) => number): Map<string, number> {
  const m = new Map<string, number>()
  for (const f of filas) m.set(clave(f), (m.get(clave(f)) ?? 0) + valor(f))
  return m
}

export function calcularInforme(db: Database.Database, E: number, tipo: TipoInforme, periodo: PeriodoInforme, ahora = new Date()): Informe {
  if (!TIPOS.includes(tipo) || !PERIODOS.includes(periodo)) throw new Error('Ese informe no existe.')
  const r = rangoPeriodo(periodo, ahora)
  const n = r.etiquetas.length
  const lineas = lineasEntre(db, E, r.inicio, r.fin)
  const lineasAnt = lineasEntre(db, E, r.anteriorInicio, r.anteriorFin)

  let serie: PuntoInforme[] = []
  let unidad: Informe['unidad'] = 'pesos'
  let comparable = true
  let rango = r.texto
  let tablas: TablaInforme[] = []
  let totalFijo: number | null = null

  if (tipo === 'ventas' || tipo === 'compras' || tipo === 'utilidad') {
    const filas = (desde: Date, hasta: Date, ls: Linea[]): { fecha: string; valor: number }[] =>
      tipo === 'ventas' ? ventasEntre(db, E, desde, hasta).map((v) => ({ fecha: v.fecha, valor: v.total }))
        : tipo === 'compras' ? comprasEntre(db, E, desde, hasta).map((c) => ({ fecha: c.fecha, valor: c.total }))
          : ls.map((l) => ({ fecha: l.fecha, valor: (l.precio - l.costo) * l.cantidad }))
    const act = porColumna(periodo, n, filas(r.inicio, r.fin, lineas))
    const ant = porColumna(periodo, n, filas(r.anteriorInicio, r.anteriorFin, lineasAnt))
    serie = r.etiquetas.map((etiqueta, i) => ({ etiqueta, valor: act[i], anterior: ant[i] }))
    if (tipo === 'compras') tablas = tablasCompras(db, E, r.inicio, r.fin)
    if (tipo === 'utilidad') tablas = [utilidadPorArticulo(lineas), utilidadPorVenta(lineas)]
  } else if (tipo === 'porUsuario') {
    const usuarios = db.prepare('SELECT u.id, u.nombre FROM usuarios u JOIN accesos a ON a.usuario_id = u.id WHERE a.empresa_id = ? ORDER BY u.id').all(E) as { id: number; nombre: string }[]
    const act = agrupar(ventasEntre(db, E, r.inicio, r.fin), (v) => String(v.usuarioId), (v) => v.total)
    const ant = agrupar(ventasEntre(db, E, r.anteriorInicio, r.anteriorFin), (v) => String(v.usuarioId), (v) => v.total)
    serie = usuarios.map((u) => ({ etiqueta: u.nombre.split(/\s+/)[0], valor: act.get(String(u.id)) ?? 0, anterior: ant.get(String(u.id)) ?? 0 }))
      .filter((p) => p.valor > 0 || (p.anterior ?? 0) > 0)
  } else if (tipo === 'masVendidos') {
    unidad = 'unidades'
    const act = agrupar(lineas, nombreVendido, (l) => l.cantidad)
    const ant = agrupar(lineasAnt, nombreVendido, (l) => l.cantidad)
    serie = [...act.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([etiqueta, valor]) => ({ etiqueta, valor, anterior: ant.get(etiqueta) ?? 0 }))
  } else if (tipo === 'inventario') {
    comparable = false
    rango = 'Hoy, con el costo de cada producto'
    // Lo que se vende se agrupa por categoría; las esencias, envases e insumos sin categoría, por su tipo.
    serie = db.prepare(`SELECT etiqueta, SUM(valor) AS valor FROM (
        SELECT CASE WHEN p.categoria_id IS NULL AND COALESCE(t.se_vende, 1) = 0 THEN t.nombre ELSE COALESCE(c.nombre, 'Sin categoría') END AS etiqueta,
          p.existencias * p.costo AS valor
        FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN tipos_producto t ON t.id = p.tipo_id
        WHERE p.empresa_id = ? AND p.activo = 1)
      GROUP BY etiqueta HAVING SUM(valor) > 0 ORDER BY valor DESC`).all(E) as PuntoInforme[]
    const inv = filasInventario(db, E)
    tablas = [{
      titulo: 'Inventario por producto',
      columnas: [
        { nombre: 'Producto', formato: 'texto' }, { nombre: 'Tipo', formato: 'texto' }, { nombre: 'Existencias', formato: 'numero' }, { nombre: 'Unidad', formato: 'texto' },
        { nombre: 'Costo unitario', formato: 'pesos' }, { nombre: 'Valor al costo', formato: 'pesos' }
      ],
      filas: inv.map((p) => [p.nombre, p.tipo, p.existencias, p.unidad, p.costo, Math.max(0, p.existencias) * p.costo]),
      total: ['Total', null, null, null, null, inv.reduce((a, p) => a + Math.max(0, p.existencias) * p.costo, 0)]
    }]
  } else if (tipo === 'bajoMinimo') {
    comparable = false
    rango = 'Hoy: lo que está por debajo de su mínimo'
    const bajos = bajoMinimo(db, E)
    serie = bajos.slice(0, 10).map((p) => ({ etiqueta: p.nombre, valor: p.reponer }))
    totalFijo = bajos.reduce((a, p) => a + p.reponer, 0)
    tablas = [{
      titulo: 'Productos bajo el mínimo',
      columnas: [
        { nombre: 'Producto', formato: 'texto' }, { nombre: 'Tipo', formato: 'texto' }, { nombre: 'Existencias', formato: 'numero' }, { nombre: 'Mínimo', formato: 'numero' },
        { nombre: 'Faltan', formato: 'numero' }, { nombre: 'Unidad', formato: 'texto' }, { nombre: 'Costo unitario', formato: 'pesos' }, { nombre: 'Costo de reponer', formato: 'pesos' }
      ],
      filas: bajos.map((p) => [p.nombre, p.tipo, p.existencias, p.minimo, p.faltan, p.unidad, p.costo, p.reponer]),
      total: ['Total', null, null, null, null, null, null, totalFijo],
      nota: bajos.some((p) => p.minimo === 0) ? 'Los agotados sin mínimo aparecen con 0 por reponer: ponles un mínimo en Productos para que Zey calcule cuánto pedir.' : undefined
    }]
  } else if (tipo === 'iva') {
    comparable = false
    const pct = ivaVentas(db, E)
    const ventas = ventasEntre(db, E, r.inicio, r.fin).reduce((a, v) => a + v.total, 0)
    const ivaV = ivaIncluido(ventas, pct)
    const facturas = facturasEntre(db, E, r.inicio, r.fin)
    const descontable = facturas.filter((f) => !f.ivaNoDescontable).reduce((a, f) => a + f.iva, 0)
    const alCosto = facturas.filter((f) => f.ivaNoDescontable).reduce((a, f) => a + f.iva, 0)
    serie = [{ etiqueta: 'IVA en ventas', valor: ivaV }, { etiqueta: 'IVA en compras', valor: descontable + alCosto }]
    totalFijo = ivaV - descontable
    tablas = [
      {
        titulo: 'Resumen de IVA',
        columnas: [{ nombre: 'Concepto', formato: 'texto' }, { nombre: 'Valor', formato: 'pesos' }],
        filas: [
          ['Ventas (con IVA incluido)', ventas],
          [`IVA en ventas (${String(pct).replace('.', ',')} %)`, ivaV],
          ['IVA en compras descontable', descontable],
          ['IVA en compras sumado al costo (no descontable)', alCosto]
        ],
        total: ['Diferencia (IVA en ventas − IVA descontable)', totalFijo],
        nota: pct === 0 ? 'El IVA de las ventas está en 0 %: si tu negocio cobra IVA, ponlo en Ajustes · Catálogo · Impuestos.' : 'Es un cálculo de apoyo para tu contador; la declaración oficial la hace él.'
      },
      {
        titulo: 'Facturas de compra con IVA',
        columnas: [{ nombre: 'Fecha', formato: 'texto' }, { nombre: 'Proveedor', formato: 'texto' }, { nombre: 'Factura', formato: 'texto' }, { nombre: 'Subtotal', formato: 'pesos' }, { nombre: 'IVA', formato: 'pesos' }, { nombre: 'Tratamiento', formato: 'texto' }],
        filas: facturas.filter((f) => f.iva > 0).map((f) => [fechaFactura(f), f.proveedor, f.numero || 'Sin número', f.subtotal, f.iva, f.ivaNoDescontable ? 'Sumado al costo' : 'Descontable']),
        total: ['Total', null, null, null, descontable + alCosto, null]
      }
    ]
  } else if (tipo === 'sinMovimiento') {
    comparable = false
    const vendidos = new Set(lineas.map((l) => l.productoId).filter(Boolean))
    const filas = db.prepare(`SELECT p.id, p.nombre, p.existencias * p.costo AS valor FROM productos p WHERE p.empresa_id = ? AND p.activo = 1 AND p.existencias > 0 AND ${SE_VENDE}`)
      .all(E) as { id: number; nombre: string; valor: number }[]
    serie = filas.filter((f) => !vendidos.has(f.id)).sort((a, b) => b.valor - a.valor).slice(0, 10).map((f) => ({ etiqueta: f.nombre, valor: f.valor }))
  } else {
    // Vencimientos: próximos 12 meses (y lo ya vencido al inicio)
    unidad = 'unidades'
    comparable = false
    rango = 'Próximos 12 meses'
    const base = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    const meses = Array.from({ length: 12 }, (_, i) => new Date(base.getFullYear(), base.getMonth() + i, 1))
    const clave = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const filas = db.prepare("SELECT vence, existencias FROM productos WHERE empresa_id = ? AND activo = 1 AND existencias > 0 AND vence <> ''")
      .all(E) as { vence: string; existencias: number }[]
    const vencido = filas.filter((f) => f.vence < clave(base)).reduce((a, f) => a + f.existencias, 0)
    serie = [
      ...(vencido ? [{ etiqueta: 'Vencido', valor: vencido }] : []),
      ...meses.map((m) => ({ etiqueta: MESES_TEXTO[m.getMonth()], valor: filas.filter((f) => f.vence === clave(m)).reduce((a, f) => a + f.existencias, 0) }))
    ]
  }

  const total = totalFijo !== null ? totalFijo : tipo === 'vencimientos'
    ? serie.slice(0, serie[0]?.etiqueta === 'Vencido' ? 4 : 3).reduce((a, p) => a + p.valor, 0)
    : serie.reduce((a, p) => a + p.valor, 0)
  const totalAnterior = serie.reduce((a, p) => a + (p.anterior ?? 0), 0)
  const v = comparable ? variacion(total, totalAnterior) : null

  // Ventas por categoría (siempre son ventas del período)
  const porCat = new Map<string, { color: string; valor: number }>()
  for (const l of lineas) {
    const x = porCat.get(l.categoria) ?? { color: l.color, valor: 0 }
    x.valor += l.precio * l.cantidad
    porCat.set(l.categoria, x)
  }
  const sumaCat = [...porCat.values()].reduce((a, x) => a + x.valor, 0)
  const ordenCat = [...porCat.entries()].sort((a, b) => b[1].valor - a[1].valor)
  const principales = ordenCat.slice(0, 5)
  const otras = ordenCat.slice(5).reduce((a, [, x]) => a + x.valor, 0)
  const categorias = [...principales.map(([nombre, x]) => ({ nombre, color: x.color, valor: x.valor })), ...(otras ? [{ nombre: 'Otras', color: '#8A86A8', valor: otras }] : [])]
    .map((c) => ({ ...c, porcentaje: sumaCat ? Math.round((c.valor / sumaCat) * 100) : 0 }))

  const masVendidos = [...agrupar(lineas, nombreVendido, (l) => l.cantidad).entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nombre, cantidad]) => ({ nombre, cantidad }))

  const esTiempo = ['ventas', 'compras', 'utilidad'].includes(tipo)
  const destacado = esTiempo
    ? indiceEnPeriodo(periodo, ahora, n)
    : serie.reduce((m, p, i, arr) => (p.valor > arr[m].valor ? i : m), 0)
  if (esTiempo) serie = serie.map((p, i) => (i > destacado ? { ...p, futuro: true } : p))

  return {
    tipo, periodo, titulo: TITULOS[tipo], rango, unidad, total, destacado,
    variacion: v === null ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v)} % ${r.comparacion}`,
    variacionPositiva: (v ?? 0) >= 0,
    comparable, serie, categorias, masVendidos, tablas,
    frases: frases(db, E, categorias, v, r.comparacion, ahora)
  }
}

function frases(db: Database.Database, E: number, categorias: Informe['categorias'], v: number | null, comparacion: string, ahora: Date): Informe['frases'] {
  const r: Informe['frases'] = []
  const top = categorias[0]
  r.push(top
    ? { marca: '↑', color: '#2EE6A8', texto: `${top.nombre} es la categoría que más vende: ${top.porcentaje} % del total.` }
    : { marca: '·', color: '#4CC9F0', texto: 'Todavía no hay ventas en este período.' })

  const productos = db.prepare(`SELECT p.nombre, p.existencias, p.stock_minimo AS minimo, p.vence FROM productos p WHERE p.empresa_id = ? AND p.activo = 1 AND ${SE_VENDE}`).all(E) as { nombre: string; existencias: number; minimo: number; vence: string | null }[]
  const agotados = productos.filter((p) => p.existencias <= 0)
  const bajos = productos.filter((p) => ['critico', 'bajo'].includes(estadoStock(p.existencias, p.minimo)))
  if (agotados.length) {
    r.push({ marca: '!', color: '#FF6B6B', texto: `${agotados[0].nombre} está agotado${agotados.length > 1 ? ` (y ${agotados.length - 1} más)` : ''}. Revisa el pedido sugerido en Compras.` })
  } else if (bajos.length) {
    r.push({ marca: '!', color: '#FFB627', texto: `${bajos.length} ${bajos.length === 1 ? 'producto está' : 'productos están'} por debajo del mínimo.` })
  } else {
    r.push({ marca: '✓', color: '#2EE6A8', texto: 'Todo el inventario está sobre el mínimo.' })
  }

  const limite = new Date(ahora.getFullYear(), ahora.getMonth() + 3, 1)
  const claveLimite = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, '0')}`
  const pronto = productos.filter((p) => p.existencias > 0 && p.vence && p.vence < claveLimite).length
  if (pronto) {
    r.push({ marca: '$', color: '#FFB627', texto: `${pronto} ${pronto === 1 ? 'producto vence' : 'productos vencen'} en los próximos 3 meses: muévelos con una promoción.` })
  } else if (v !== null) {
    r.push({ marca: '$', color: '#FFB627', texto: `El resultado ${v >= 0 ? 'subió' : 'bajó'} ${Math.abs(v)} % ${comparacion}.` })
  } else {
    r.push({ marca: '$', color: '#FFB627', texto: 'Nada vence en los próximos 3 meses.' })
  }
  return r
}

// ── Excel del mes ──

/**
 * Tablas del Excel del mes: Ventas (cada artículo vendido), Compras (facturas), Inventario (como está hoy)
 * y Utilidad (por producto o combo). El título de cada tabla es el nombre de su hoja.
 */
export function tablasDelMes(db: Database.Database, E: number, ano: number, mes: number): TablaInforme[] {
  const desde = new Date(ano, mes - 1, 1)
  const hasta = new Date(ano, mes, 1)
  const pesos = (nombre: string): { nombre: string; formato: 'pesos' } => ({ nombre, formato: 'pesos' })
  const texto = (nombre: string): { nombre: string; formato: 'texto' } => ({ nombre, formato: 'texto' })

  const detalle = db.prepare(`SELECT v.id AS venta, v.fecha, COALESCE(u.nombre, '') AS vendedor, COALESCE(v.cliente, 'Cliente general') AS cliente,
      COALESCE(v.medio_pago, '') AS medio, d.tipo, e.nombre AS esencia, pr.nombre AS promocion, COALESCE(p.nombre, d.descripcion, 'Artículo') AS nombre,
      COALESCE(d.descripcion, '') AS descripcion, d.cantidad, d.precio_unitario AS precio, COALESCE(d.costo_unitario, p.costo, 0) AS costo
    FROM detalle_venta d JOIN ventas v ON v.id = d.venta_id
    LEFT JOIN usuarios u ON u.id = v.usuario_id LEFT JOIN productos p ON p.id = d.producto_id
    LEFT JOIN esencias e ON e.id = d.esencia_id LEFT JOIN promociones pr ON pr.id = d.promocion_id
    WHERE v.empresa_id = ? AND v.anulada = 0 AND v.fecha >= ? AND v.fecha < ? ORDER BY v.id, d.id`)
    .all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as {
      venta: number; fecha: string; vendedor: string; cliente: string; medio: string; tipo: string; esencia: string | null; promocion: string | null
      nombre: string; descripcion: string; cantidad: number; precio: number; costo: number
    }[]
  const fechaHora = (t: string): string => deTextoSqlite(t).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  const sumaV = detalle.reduce((a, d) => ({ cantidad: a.cantidad + d.cantidad, total: a.total + d.precio * d.cantidad, costo: a.costo + d.costo * d.cantidad }), { cantidad: 0, total: 0, costo: 0 })
  const ventas: TablaInforme = {
    titulo: 'Ventas',
    columnas: [
      texto('Fecha'), { nombre: 'Venta', formato: 'numero' }, texto('Vendedor'), texto('Cliente'), texto('Medio de pago'), texto('Artículo'), texto('Tipo'),
      { nombre: 'Cantidad', formato: 'numero' }, pesos('Precio unitario'), pesos('Total'), pesos('Costo'), pesos('Utilidad')
    ],
    filas: detalle.map((d) => [fechaHora(d.fecha), d.venta, d.vendedor, d.cliente, d.medio,
      d.tipo === 'producto' ? d.nombre : d.descripcion || nombreUtilidad(d), TIPO_LINEA[d.tipo] ?? 'Producto',
      d.cantidad, d.precio, d.precio * d.cantidad, d.costo * d.cantidad, (d.precio - d.costo) * d.cantidad]),
    total: ['Total', null, null, null, null, null, null, sumaV.cantidad, null, sumaV.total, sumaV.costo, sumaV.total - sumaV.costo],
    nota: 'Las ventas anuladas no aparecen.'
  }

  const compras = { ...tablasCompras(db, E, desde, hasta)[1], titulo: 'Compras', nota: 'Solo facturas confirmadas (las anuladas y los borradores no cuentan).' }

  const inv = filasInventario(db, E)
  const valorInv = inv.reduce((a, p) => a + Math.max(0, p.existencias) * p.costo, 0)
  const inventario: TablaInforme = {
    titulo: 'Inventario',
    columnas: [
      texto('Producto'), texto('Tipo'), texto('Categoría'), { nombre: 'Existencias', formato: 'numero' }, texto('Unidad'),
      { nombre: 'Mínimo', formato: 'numero' }, pesos('Costo unitario'), pesos('Valor al costo')
    ],
    filas: inv.map((p) => [p.nombre, p.tipo, p.categoria, p.existencias, p.unidad, p.minimo, p.costo, Math.max(0, p.existencias) * p.costo]),
    total: ['Total', null, null, null, null, null, null, valorInv],
    nota: 'Existencias y costos del día en que se actualizó este archivo.'
  }

  const utilidad = { ...utilidadPorArticulo(lineasEntre(db, E, desde, hasta)), titulo: 'Utilidad' }
  return [ventas, compras, inventario, utilidad]
}
