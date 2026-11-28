// Catálogo en Ajustes: categorías y promociones, regalos y combos.
import type Database from 'better-sqlite3'
import type { Categoria, Promocion, TipoPromocion } from '@compartido/tipos'

const COLORES = ['#2EE6A8', '#4CC9F0', '#FFB627', '#F15BB5', '#9B5DE5', '#FF6B6B']
const TIPOS: TipoPromocion[] = ['Promoción', 'Regalo', 'Combo']

export function crearCategoria(db: Database.Database, empresaId: number, nombre: string): Categoria {
  const n = nombre.trim()
  if (!n) throw new Error('Escribe el nombre de la categoría.')
  if (db.prepare('SELECT 1 FROM categorias WHERE empresa_id = ? AND lower(nombre) = lower(?)').get(empresaId, n)) throw new Error('Ya existe esa categoría.')
  const total = (db.prepare('SELECT COUNT(*) AS n FROM categorias WHERE empresa_id = ?').get(empresaId) as { n: number }).n
  const color = COLORES[total % COLORES.length]
  const id = Number(db.prepare('INSERT INTO categorias (empresa_id, nombre, color) VALUES (?, ?, ?)').run(empresaId, n, color).lastInsertRowid)
  return { id, nombre: n, color }
}

export function borrarCategoria(db: Database.Database, empresaId: number, id: number): void {
  const c = db.prepare('SELECT nombre FROM categorias WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { nombre: string } | undefined
  if (!c) throw new Error('Esa categoría no existe.')
  const usados = (db.prepare('SELECT COUNT(*) AS n FROM productos WHERE categoria_id = ? AND activo = 1').get(id) as { n: number }).n
  if (usados > 0) throw new Error(`${c.nombre} tiene ${usados} ${usados === 1 ? 'producto' : 'productos'}. Cámbialos de categoría antes de quitarla.`)
  db.prepare('UPDATE productos SET categoria_id = NULL WHERE categoria_id = ?').run(id)
  db.prepare('DELETE FROM categorias WHERE id = ?').run(id)
}

export function listarPromociones(db: Database.Database, empresaId: number): Promocion[] {
  return db.prepare("SELECT id, tipo, nombre, COALESCE(incluye, '') AS incluye, COALESCE(precio, 0) AS precio FROM promociones WHERE empresa_id = ? AND activa = 1 ORDER BY id")
    .all(empresaId) as Promocion[]
}

export function crearPromocion(db: Database.Database, empresaId: number, p: Omit<Promocion, 'id'>): Promocion {
  if (!TIPOS.includes(p.tipo)) throw new Error('Elige el tipo: promoción, regalo o combo.')
  if (!p.nombre.trim()) throw new Error('Escribe el nombre de la promoción.')
  if (!Number.isInteger(p.precio) || p.precio < 0) throw new Error('El precio debe ser un número entero sin negativos.')
  const id = Number(db.prepare('INSERT INTO promociones (empresa_id, tipo, nombre, incluye, precio) VALUES (?, ?, ?, ?, ?)')
    .run(empresaId, p.tipo, p.nombre.trim(), p.incluye.trim(), p.precio).lastInsertRowid)
  return { id, tipo: p.tipo, nombre: p.nombre.trim(), incluye: p.incluye.trim(), precio: p.precio }
}

/** Las promociones no se borran: se desactivan (quedan en las ventas pasadas). */
export function quitarPromocion(db: Database.Database, empresaId: number, id: number): void {
  db.prepare('UPDATE promociones SET activa = 0 WHERE id = ? AND empresa_id = ?').run(id, empresaId)
}
