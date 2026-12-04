// Informes: 8 tipos por período (Hoy, Semana, Mes, Año), con ventas por categoría, más vendidos y frases de análisis.
import type Database from 'better-sqlite3'
import type { Informe, PeriodoInforme, PuntoInforme, TipoInforme } from '@compartido/tipos'
import { MESES_TEXTO, aTextoSqlite, deTextoSqlite, indiceEnPeriodo, rangoPeriodo, variacion } from '@compartido/reglas/periodos'
import { estadoStock } from '@compartido/reglas/stock'
import { TITULOS } from '@compartido/informes'
import { SE_VENDE } from './inventario'

const TIPOS = Object.keys(TITULOS) as TipoInforme[]
const PERIODOS: PeriodoInforme[] = ['hoy', 'semana', 'mes', 'ano']
const COLOR_FRAGANCIAS = '#C9C4E6'

interface Linea {
  fecha: string
  usuarioId: number | null
  tipo: string
  productoId: number | null
  esencia: string | null
  nombre: string
  categoria: string
  color: string
  cantidad: number
  precio: number
  costo: number
}

function lineasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): Linea[] {
  return db.prepare(`SELECT v.fecha, v.usuario_id AS usuarioId, d.tipo, d.producto_id AS productoId, e.nombre AS esencia,
      COALESCE(p.nombre, d.descripcion, 'Artículo') AS nombre,
      CASE WHEN d.tipo = 'fragancia' THEN 'Fragancias preparadas' ELSE COALESCE(c.nombre, 'Sin categoría') END AS categoria,
      CASE WHEN d.tipo = 'fragancia' THEN '${COLOR_FRAGANCIAS}' ELSE COALESCE(c.color, '#C9C4E6') END AS color,
      d.cantidad, d.precio_unitario AS precio, COALESCE(d.costo_unitario, p.costo, 0) AS costo
    FROM detalle_venta d JOIN ventas v ON v.id = d.venta_id
    LEFT JOIN productos p ON p.id = d.producto_id LEFT JOIN categorias c ON c.id = p.categoria_id LEFT JOIN esencias e ON e.id = d.esencia_id
    WHERE v.empresa_id = ? AND v.anulada = 0 AND v.fecha >= ? AND v.fecha < ?`).all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as Linea[]
}

function ventasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): { total: number; fecha: string; usuarioId: number | null }[] {
  return db.prepare('SELECT total, fecha, usuario_id AS usuarioId FROM ventas WHERE empresa_id = ? AND anulada = 0 AND fecha >= ? AND fecha < ?')
    .all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as { total: number; fecha: string; usuarioId: number | null }[]
}

/**
 * Compras del período: facturas confirmadas (por su fecha) y órdenes antiguas ya recibidas que no pasaron por factura.
 * La fecha de la factura se toma al mediodía local para que caiga en el día correcto.
 */
function comprasEntre(db: Database.Database, E: number, desde: Date, hasta: Date): { total: number; fecha: string }[] {
  const facturas = (db.prepare("SELECT total, fecha FROM facturas_compra WHERE empresa_id = ? AND estado = 'confirmada'").all(E) as { total: number; fecha: string }[])
    .map((f) => { const [a, m, d] = f.fecha.split('-').map(Number); return { total: f.total, momento: new Date(a, m - 1, d, 12) } })
    .filter((f) => f.momento >= desde && f.momento < hasta)
    .map((f) => ({ total: f.total, fecha: aTextoSqlite(f.momento) }))
  const ordenes = db.prepare(`SELECT COALESCE(total, 0) AS total, fecha FROM ordenes_compra
      WHERE empresa_id = ? AND estado = 'Recibida' AND factura_id IS NULL AND fecha >= ? AND fecha < ?`)
    .all(E, aTextoSqlite(desde), aTextoSqlite(hasta)) as { total: number; fecha: string }[]
  return [...facturas, ...ordenes]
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

  if (tipo === 'ventas' || tipo === 'compras' || tipo === 'utilidad') {
    const filas = (desde: Date, hasta: Date, ls: Linea[]): { fecha: string; valor: number }[] =>
      tipo === 'ventas' ? ventasEntre(db, E, desde, hasta).map((v) => ({ fecha: v.fecha, valor: v.total }))
        : tipo === 'compras' ? comprasEntre(db, E, desde, hasta).map((c) => ({ fecha: c.fecha, valor: c.total }))
          : ls.map((l) => ({ fecha: l.fecha, valor: (l.precio - l.costo) * l.cantidad }))
    const act = porColumna(periodo, n, filas(r.inicio, r.fin, lineas))
    const ant = porColumna(periodo, n, filas(r.anteriorInicio, r.anteriorFin, lineasAnt))
    serie = r.etiquetas.map((etiqueta, i) => ({ etiqueta, valor: act[i], anterior: ant[i] }))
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

  const total = tipo === 'vencimientos'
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
    comparable, serie, categorias, masVendidos,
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
