// Piezas comunes del inventario único: tipos de producto, unidades de medida y el módulo de Fragancias.
// Las esencias y los frascos son productos (tipo "esencia" y "envase"): su stock y su costo viven en `productos`.
import type Database from 'better-sqlite3'

/** Claves que usa el sistema. Los nombres se pueden cambiar en Ajustes; las claves no. */
export type ClaveTipo = 'terminado' | 'esencia' | 'envase' | 'insumo'
export type ClaveUnidad = 'und' | 'ml'

const UNIDADES_BASE: [ClaveUnidad, string, string][] = [
  ['und', 'Unidad', 'und'],
  ['ml', 'Mililitro', 'ml']
]
const TIPOS_BASE: [ClaveTipo, string, ClaveUnidad, number][] = [
  ['terminado', 'Productos terminados', 'und', 1],
  ['esencia', 'Esencias', 'ml', 0],
  ['envase', 'Envases', 'und', 0],
  ['insumo', 'Otros insumos', 'und', 0]
]

/**
 * Deja lista una empresa nueva: unidades y tipos por defecto y el módulo de Fragancias encendido o apagado.
 * Se puede llamar varias veces: no duplica nada.
 */
export function prepararEmpresa(db: Database.Database, empresaId: number, fragancias: boolean): void {
  const insU = db.prepare('INSERT OR IGNORE INTO unidades (empresa_id, nombre, abreviatura, clave) VALUES (?, ?, ?, ?)')
  for (const [clave, nombre, abrev] of UNIDADES_BASE) {
    if (!db.prepare('SELECT 1 FROM unidades WHERE empresa_id = ? AND clave = ?').get(empresaId, clave)) insU.run(empresaId, nombre, abrev, clave)
  }
  const insT = db.prepare('INSERT OR IGNORE INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden) VALUES (?, ?, ?, ?, ?, ?)')
  TIPOS_BASE.forEach(([clave, nombre, unidad, seVende], i) => {
    if (!db.prepare('SELECT 1 FROM tipos_producto WHERE empresa_id = ? AND clave = ?').get(empresaId, clave)) {
      insT.run(empresaId, nombre, clave, idUnidad(db, empresaId, unidad), seVende, i + 1)
    }
  })
  db.prepare('INSERT OR IGNORE INTO configuracion (empresa_id, clave, valor) VALUES (?, ?, ?)').run(empresaId, 'modulo_fragancias', fragancias ? '1' : '0')
}

export function idTipo(db: Database.Database, empresaId: number, clave: ClaveTipo): number {
  const f = db.prepare('SELECT id FROM tipos_producto WHERE empresa_id = ? AND clave = ?').get(empresaId, clave) as { id: number } | undefined
  if (!f) throw new Error('Faltan los tipos de producto de esta empresa.')
  return f.id
}

export function idUnidad(db: Database.Database, empresaId: number, clave: ClaveUnidad): number {
  const f = db.prepare('SELECT id FROM unidades WHERE empresa_id = ? AND clave = ?').get(empresaId, clave) as { id: number } | undefined
  if (!f) throw new Error('Faltan las unidades de medida de esta empresa.')
  return f.id
}

export function moduloFragancias(db: Database.Database, empresaId: number): boolean {
  const f = db.prepare("SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = 'modulo_fragancias'").get(empresaId) as { valor: string } | undefined
  return f?.valor === '1'
}

/** Condición SQL (alias `p` para productos) para lo que se vende directo y llena los estantes del Panel. */
export const SE_VENDE = 'EXISTS (SELECT 1 FROM tipos_producto t WHERE t.id = p.tipo_id AND t.se_vende = 1)'

/** Crea el producto que respalda una esencia o un frasco y devuelve su id. */
export function crearProductoDeInsumo(
  db: Database.Database, empresaId: number, usuarioId: number | null,
  d: { nombre: string; clave: 'esencia' | 'envase'; costo: number; existencias: number }
): number {
  const id = Number(db.prepare(`INSERT INTO productos (empresa_id, nombre, precio, costo, existencias, stock_minimo, tipo_id, unidad_id)
    VALUES (?, ?, 0, ?, ?, 0, ?, ?)`).run(empresaId, d.nombre, d.costo, d.existencias, idTipo(db, empresaId, d.clave),
    idUnidad(db, empresaId, d.clave === 'esencia' ? 'ml' : 'und')).lastInsertRowid)
  if (d.existencias > 0) {
    db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
      VALUES (?, ?, 'entrada', ?, ?, ?, 'Inventario inicial')`).run(empresaId, usuarioId, id, d.existencias, d.costo)
  }
  return id
}

/**
 * Cambia el stock de un producto a un valor exacto dejando el ajuste en el kárdex.
 * Lo usan los diálogos de esencia y frasco en Fragancias (donde se escribe el stock directamente).
 */
export function ajustarExistencias(db: Database.Database, empresaId: number, usuarioId: number | null, productoId: number, nuevo: number, nota: string): void {
  const p = db.prepare('SELECT existencias, costo FROM productos WHERE id = ? AND empresa_id = ?').get(productoId, empresaId) as { existencias: number; costo: number } | undefined
  if (!p) throw new Error('No se encontró el producto.')
  const cambio = nuevo - p.existencias
  if (cambio === 0) return
  db.prepare('UPDATE productos SET existencias = ? WHERE id = ?').run(nuevo, productoId)
  db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
    VALUES (?, ?, 'ajuste', ?, ?, ?, ?)`).run(empresaId, usuarioId, productoId, cambio, p.costo, nota)
}
