// Datos del panel principal: estantes por categoría, ventas de hoy y movimientos recientes.
import type Database from 'better-sqlite3'
import type { EstanteCategoria, MovimientoReciente, ResumenPanel, TipoMovimiento } from '@compartido/tipos'
import { nivelCategoria } from '@compartido/reglas/stock'
import { SE_VENDE } from './inventario'

/** Fecha local → texto UTC como lo guarda SQLite (CURRENT_TIMESTAMP). */
function aTextoSqlite(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ')
}

export function resumenPanel(db: Database.Database, empresaId: number): ResumenPanel {
  const categorias = db.prepare("SELECT id, nombre, COALESCE(color, '#C9C4E6') AS color FROM categorias WHERE empresa_id = ? ORDER BY id").all(empresaId) as { id: number; nombre: string; color: string }[]
  // Los estantes muestran lo que se vende (no las esencias, envases ni insumos).
  const productos = db.prepare(`SELECT p.id, p.categoria_id AS categoriaId, p.nombre, COALESCE(p.codigo, '') AS codigo, p.existencias, p.stock_minimo AS stockMinimo
    FROM productos p WHERE p.empresa_id = ? AND p.activo = 1 AND ${SE_VENDE} ORDER BY p.nombre`).all(empresaId) as (EstanteCategoria['productos'][number] & { categoriaId: number | null })[]

  const estantes: EstanteCategoria[] = categorias
    .map((c) => {
      const propios = productos.filter((p) => p.categoriaId === c.id).map(({ categoriaId: _c, ...p }) => p)
      return { ...c, nivel: nivelCategoria(propios), referencias: propios.length, productos: propios }
    })
    .filter((e) => e.referencias > 0)

  // Ventas de hoy (hora local)
  const inicio = new Date()
  inicio.setHours(0, 0, 0, 0)
  const ventas = db.prepare('SELECT total, fecha FROM ventas WHERE empresa_id = ? AND anulada = 0 AND fecha >= ?')
    .all(empresaId, aTextoSqlite(inicio)) as { total: number; fecha: string }[]
  const porHora = Array.from({ length: 24 }, () => 0)
  for (const v of ventas) porHora[new Date(v.fecha.replace(' ', 'T') + 'Z').getHours()] += v.total

  const filas = db.prepare(`SELECT m.id, m.tipo, m.cantidad, m.fecha, COALESCE(m.nota, '') AS nota,
      p.nombre AS producto, e.nombre AS esencia, f.nombre AS frasco
    FROM movimientos_inventario m
    LEFT JOIN productos p ON p.id = m.producto_id LEFT JOIN esencias e ON e.id = m.esencia_id LEFT JOIN frascos f ON f.id = m.frasco_id
    WHERE m.empresa_id = ? ORDER BY m.id DESC LIMIT 6`).all(empresaId) as { id: number; tipo: TipoMovimiento; cantidad: number; fecha: string; nota: string; producto: string | null; esencia: string | null; frasco: string | null }[]
  const NOMBRE: Record<TipoMovimiento, string> = { venta: 'Venta', entrada: 'Entrada', salida: 'Salida', ajuste: 'Ajuste', devolucion: 'Devolución', compra: 'Compra', anulacion_compra: 'Compra anulada', regalo: 'Regalo' }
  const movimientos: MovimientoReciente[] = filas.map((m) => {
    const n = Math.abs(m.cantidad)
    const que = m.esencia ? `ml de ${m.esencia}` : m.frasco ? `frasco ${m.frasco.toLowerCase()}` : m.producto ?? 'artículo'
    return { id: m.id, tipo: m.tipo, cantidad: m.cantidad, fecha: m.fecha, descripcion: `${NOMBRE[m.tipo]}: ${n} ${que}` }
  })

  return {
    estantes,
    agotados: productos.filter((p) => p.existencias <= 0).length,
    ventasHoy: { total: ventas.reduce((a, v) => a + v.total, 0), cantidad: ventas.length, porHora },
    movimientos
  }
}
