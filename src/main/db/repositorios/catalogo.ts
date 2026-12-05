// Catálogo en Ajustes: categorías y promociones, regalos y combos.
import type Database from 'better-sqlite3'
import type { Categoria, DatosPromocion, ItemCombo, Promocion, TipoPromocion } from '@compartido/tipos'
import { moduloFragancias } from './inventario'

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
  const promos = db.prepare("SELECT id, tipo, nombre, COALESCE(incluye, '') AS incluye, COALESCE(precio, 0) AS precio FROM promociones WHERE empresa_id = ? AND activa = 1 ORDER BY id")
    .all(empresaId) as Omit<Promocion, 'items' | 'porRearmar'>[]
  const items = db.prepare(`SELECT i.id, i.tipo, i.producto_id AS productoId, p.nombre AS producto, COALESCE(u.abreviatura, 'und') AS unidad, COALESCE(p.costo, 0) AS costo,
      i.cantidad, i.tamano_ml AS tamanoMl, i.nombre
    FROM combo_items i LEFT JOIN productos p ON p.id = i.producto_id LEFT JOIN unidades u ON u.id = p.unidad_id
    WHERE i.promocion_id = ? ORDER BY i.orden, i.id`)
  return promos.map((p) => {
    const lista = items.all(p.id) as ItemCombo[]
    return { ...p, items: lista, porRearmar: lista.length === 0 }
  })
}

/** Crea o edita una promoción, combo o regalo con lo que incluye. Un regalo vale $ 0. */
export function guardarPromocion(db: Database.Database, empresaId: number, p: DatosPromocion): Promocion {
  if (!TIPOS.includes(p.tipo)) throw new Error('Elige el tipo: promoción, regalo o combo.')
  const nombre = String(p.nombre ?? '').trim().slice(0, 80)
  if (!nombre) throw new Error('Escribe el nombre de la promoción.')
  const precio = p.tipo === 'Regalo' ? 0 : p.precio
  if (!Number.isInteger(precio) || precio < 0) throw new Error('El precio debe ser un número entero sin negativos.')
  if (p.tipo !== 'Regalo' && precio <= 0) throw new Error('Escribe el precio del combo (mayor que cero).')
  if (!Array.isArray(p.items) || p.items.length === 0) throw new Error('Agrega al menos un producto o una fragancia a preparar.')
  if (p.items.length > 30) throw new Error('La promoción tiene demasiados productos.')
  const conFragancias = moduloFragancias(db, empresaId)
  for (const it of p.items) {
    if (!Number.isInteger(it.cantidad) || it.cantidad <= 0 || it.cantidad > 10000) throw new Error('Cada producto de la promoción debe tener cantidad mayor que cero.')
    if (it.tipo === 'producto') {
      if (!db.prepare('SELECT 1 FROM productos WHERE id = ? AND empresa_id = ? AND activo = 1').get(it.productoId, empresaId)) throw new Error('Un producto de la promoción ya no está en el catálogo.')
    } else if (it.tipo === 'fragancia') {
      if (!conFragancias) throw new Error('Para incluir fragancias a preparar, enciende Fragancias en Ajustes · Catálogo.')
      if (it.tamanoMl != null && !db.prepare('SELECT 1 FROM tamanos WHERE empresa_id = ? AND ml = ?').get(empresaId, it.tamanoMl)) throw new Error(`No existe el tamaño de ${it.tamanoMl} ml en Fragancias.`)
    } else throw new Error('Tipo de producto no válido en la promoción.')
  }
  const incluye = String(p.incluye ?? '').trim().slice(0, 300)
  const id = db.transaction(() => {
    let id = p.id
    if (id) {
      if (!db.prepare('SELECT 1 FROM promociones WHERE id = ? AND empresa_id = ? AND activa = 1').get(id, empresaId)) throw new Error('Esa promoción no existe.')
      db.prepare('UPDATE promociones SET tipo = ?, nombre = ?, incluye = ?, precio = ? WHERE id = ?').run(p.tipo, nombre, incluye, precio, id)
      db.prepare('DELETE FROM combo_items WHERE promocion_id = ?').run(id)
    } else {
      id = Number(db.prepare('INSERT INTO promociones (empresa_id, tipo, nombre, incluye, precio) VALUES (?, ?, ?, ?, ?)').run(empresaId, p.tipo, nombre, incluye, precio).lastInsertRowid)
    }
    const ins = db.prepare('INSERT INTO combo_items (promocion_id, tipo, producto_id, cantidad, tamano_ml, nombre, orden) VALUES (?, ?, ?, ?, ?, ?, ?)')
    p.items.forEach((it, i) => ins.run(id, it.tipo, it.tipo === 'producto' ? it.productoId : null, it.cantidad,
      it.tipo === 'fragancia' ? it.tamanoMl ?? null : null,
      it.tipo === 'fragancia' ? (String(it.nombre ?? '').trim().slice(0, 60) || (it.tamanoMl ? `Fragancia ${it.tamanoMl} ml` : 'Fragancia a preparar')) : '', i))
    return id!
  })()
  return listarPromociones(db, empresaId).find((x) => x.id === id)!
}

/** Las promociones no se borran: se desactivan (quedan en las ventas pasadas). */
export function quitarPromocion(db: Database.Database, empresaId: number, id: number): void {
  db.prepare('UPDATE promociones SET activa = 0 WHERE id = ? AND empresa_id = ?').run(id, empresaId)
}
