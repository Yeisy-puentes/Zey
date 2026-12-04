// Piezas comunes del inventario único: tipos de producto, unidades de medida y el módulo de Fragancias.
// Las esencias y los frascos son productos (tipo "esencia" y "envase"): su stock y su costo viven en `productos`.
import type Database from 'better-sqlite3'
import type { Margenes, TipoProducto, Unidad } from '@compartido/tipos'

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
  const insT = db.prepare('INSERT OR IGNORE INTO tipos_producto (empresa_id, nombre, clave, unidad_id, se_vende, orden, activo) VALUES (?, ?, ?, ?, ?, ?, ?)')
  TIPOS_BASE.forEach(([clave, nombre, unidad, seVende], i) => {
    if (!db.prepare('SELECT 1 FROM tipos_producto WHERE empresa_id = ? AND clave = ?').get(empresaId, clave)) {
      // Sin Fragancias, el tipo "Esencias" queda oculto (se puede activar en Ajustes).
      insT.run(empresaId, nombre, clave, idUnidad(db, empresaId, unidad), seVende, i + 1, clave === 'esencia' && !fragancias ? 0 : 1)
    }
  })
  const conf = db.prepare('INSERT OR IGNORE INTO configuracion (empresa_id, clave, valor) VALUES (?, ?, ?)')
  conf.run(empresaId, 'modulo_fragancias', fragancias ? '1' : '0')
  conf.run(empresaId, 'margen_general', '50')
  conf.run(empresaId, 'iva_compras_no_descontable', '0')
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

// ── Módulo de Fragancias ──

/** Enciende o apaga Fragancias. Los datos (esencias, frascos, precios) se conservan. */
export function cambiarModuloFragancias(db: Database.Database, empresaId: number, encendido: boolean): void {
  db.transaction(() => {
    db.prepare(`INSERT INTO configuracion (empresa_id, clave, valor) VALUES (?, 'modulo_fragancias', ?)
      ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = excluded.valor`).run(empresaId, encendido ? '1' : '0')
    // Al encenderlo, el tipo "Esencias" vuelve a aparecer en Productos.
    if (encendido) db.prepare("UPDATE tipos_producto SET activo = 1 WHERE empresa_id = ? AND clave = 'esencia'").run(empresaId)
  })()
}

export function exigirFragancias(db: Database.Database, empresaId: number): void {
  if (!moduloFragancias(db, empresaId)) throw new Error('Fragancias está apagado en esta empresa. Actívalo en Ajustes · Catálogo.')
}

// ── Tipos de producto ──

export function listarTipos(db: Database.Database, empresaId: number): TipoProducto[] {
  const filas = db.prepare(`SELECT t.id, t.nombre, t.clave, t.unidad_id AS unidadId, t.se_vende AS seVende, t.activo,
      (SELECT COUNT(*) FROM productos p WHERE p.tipo_id = t.id AND p.activo = 1) AS productos
    FROM tipos_producto t WHERE t.empresa_id = ? ORDER BY t.orden, t.id`).all(empresaId) as (Omit<TipoProducto, 'seVende' | 'activo'> & { seVende: number; activo: number })[]
  return filas.map((t) => ({ ...t, seVende: !!t.seVende, activo: !!t.activo }))
}

export function guardarTipo(db: Database.Database, empresaId: number, t: { id?: number; nombre: string; unidadId: number | null; seVende: boolean; activo: boolean }): TipoProducto {
  const nombre = t.nombre.trim()
  if (!nombre) throw new Error('Escribe el nombre del tipo.')
  if (nombre.length > 40) throw new Error('El nombre del tipo es muy largo.')
  if (t.unidadId !== null && !db.prepare('SELECT 1 FROM unidades WHERE id = ? AND empresa_id = ?').get(t.unidadId, empresaId)) throw new Error('Esa unidad no existe.')
  const repetido = db.prepare('SELECT id FROM tipos_producto WHERE empresa_id = ? AND lower(nombre) = lower(?)').get(empresaId, nombre) as { id: number } | undefined
  if (repetido && repetido.id !== t.id) throw new Error('Ya hay un tipo con ese nombre.')
  let id = t.id
  if (id) {
    const actual = db.prepare('SELECT clave FROM tipos_producto WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { clave: string | null } | undefined
    if (!actual) throw new Error('Ese tipo no existe.')
    if (actual.clave === 'terminado' && (!t.activo || !t.seVende)) throw new Error('Productos terminados siempre se vende y no se puede ocultar.')
    db.prepare('UPDATE tipos_producto SET nombre = ?, unidad_id = ?, se_vende = ?, activo = ? WHERE id = ?').run(nombre, t.unidadId, t.seVende ? 1 : 0, t.activo ? 1 : 0, id)
  } else {
    const orden = (db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 AS n FROM tipos_producto WHERE empresa_id = ?').get(empresaId) as { n: number }).n
    id = Number(db.prepare('INSERT INTO tipos_producto (empresa_id, nombre, unidad_id, se_vende, activo, orden) VALUES (?, ?, ?, ?, ?, ?)')
      .run(empresaId, nombre, t.unidadId, t.seVende ? 1 : 0, t.activo ? 1 : 0, orden).lastInsertRowid)
  }
  return listarTipos(db, empresaId).find((x) => x.id === id)!
}

/** Solo se borran los tipos creados por la empresa y sin productos; los del sistema se pueden ocultar. */
export function quitarTipo(db: Database.Database, empresaId: number, id: number): void {
  const t = db.prepare('SELECT nombre, clave FROM tipos_producto WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { nombre: string; clave: string | null } | undefined
  if (!t) throw new Error('Ese tipo no existe.')
  if (t.clave) throw new Error(`${t.nombre} lo usa Zey: en vez de borrarlo, puedes ocultarlo.`)
  const n = (db.prepare('SELECT COUNT(*) AS n FROM productos WHERE tipo_id = ?').get(id) as { n: number }).n
  if (n > 0) throw new Error(`${t.nombre} tiene ${n} ${n === 1 ? 'producto' : 'productos'}: cámbialos de tipo u oculta el tipo.`)
  db.prepare('DELETE FROM tipos_producto WHERE id = ?').run(id)
}

// ── Unidades de medida ──

export function listarUnidades(db: Database.Database, empresaId: number): Unidad[] {
  const filas = db.prepare(`SELECT u.id, u.nombre, u.abreviatura, u.clave, u.activo,
      (SELECT COUNT(*) FROM productos p WHERE p.unidad_id = u.id AND p.activo = 1) AS productos
    FROM unidades u WHERE u.empresa_id = ? ORDER BY u.id`).all(empresaId) as (Omit<Unidad, 'activo'> & { activo: number })[]
  return filas.map((u) => ({ ...u, activo: !!u.activo }))
}

export function guardarUnidad(db: Database.Database, empresaId: number, u: { id?: number; nombre: string; abreviatura: string; activo: boolean }): Unidad {
  const nombre = u.nombre.trim()
  const abrev = u.abreviatura.trim()
  if (!nombre) throw new Error('Escribe el nombre de la unidad.')
  if (!abrev || abrev.length > 8) throw new Error('La abreviatura debe tener entre 1 y 8 letras (ej. kg, m, caja).')
  const repetida = db.prepare('SELECT id FROM unidades WHERE empresa_id = ? AND lower(abreviatura) = lower(?)').get(empresaId, abrev) as { id: number } | undefined
  if (repetida && repetida.id !== u.id) throw new Error('Ya hay una unidad con esa abreviatura.')
  let id = u.id
  if (id) {
    const actual = db.prepare('SELECT clave FROM unidades WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { clave: string | null } | undefined
    if (!actual) throw new Error('Esa unidad no existe.')
    if (actual.clave && !u.activo) throw new Error('Esa unidad la usa Zey: no se puede ocultar.')
    db.prepare('UPDATE unidades SET nombre = ?, abreviatura = ?, activo = ? WHERE id = ?').run(nombre, abrev, u.activo ? 1 : 0, id)
  } else {
    id = Number(db.prepare('INSERT INTO unidades (empresa_id, nombre, abreviatura, activo) VALUES (?, ?, ?, ?)').run(empresaId, nombre, abrev, u.activo ? 1 : 0).lastInsertRowid)
  }
  return listarUnidades(db, empresaId).find((x) => x.id === id)!
}

export function quitarUnidad(db: Database.Database, empresaId: number, id: number): void {
  const u = db.prepare('SELECT nombre, clave FROM unidades WHERE id = ? AND empresa_id = ?').get(id, empresaId) as { nombre: string; clave: string | null } | undefined
  if (!u) throw new Error('Esa unidad no existe.')
  if (u.clave) throw new Error(`${u.nombre} la usa Zey: no se puede borrar.`)
  const n = (db.prepare('SELECT (SELECT COUNT(*) FROM productos WHERE unidad_id = ?) + (SELECT COUNT(*) FROM tipos_producto WHERE unidad_id = ?) AS n').get(id, id) as { n: number }).n
  if (n > 0) throw new Error(`${u.nombre} está en uso: cámbiala en los productos y tipos que la usan.`)
  db.prepare('DELETE FROM unidades WHERE id = ?').run(id)
}

// ── Márgenes de ganancia ──

export function margenGeneral(db: Database.Database, empresaId: number): number {
  const f = db.prepare("SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = 'margen_general'").get(empresaId) as { valor: string } | undefined
  const n = Number(f?.valor)
  return Number.isFinite(n) && n >= 0 ? n : 50
}

/** Condición SQL (alias `p` y `c`) del margen que se aplica: el del producto, el de su categoría o el general (`?`). */
export const MARGEN_EFECTIVO = 'COALESCE(p.margen, c.margen, ?)'

export function leerMargenes(db: Database.Database, empresaId: number): Margenes {
  const categorias = db.prepare("SELECT id, nombre, COALESCE(color, '#C9C4E6') AS color, margen FROM categorias WHERE empresa_id = ? ORDER BY id").all(empresaId) as Margenes['categorias']
  return { general: margenGeneral(db, empresaId), categorias }
}

export function validarMargen(m: number | null): number | null {
  if (m === null) return null
  if (!Number.isFinite(m) || m < 0 || m > 1000) throw new Error('El margen debe ser un porcentaje entre 0 y 1000.')
  return Math.round(m * 10) / 10
}

export function guardarMargenes(db: Database.Database, empresaId: number, m: { general: number; categorias: { id: number; margen: number | null }[] }): Margenes {
  const general = validarMargen(m.general)
  db.transaction(() => {
    db.prepare(`INSERT INTO configuracion (empresa_id, clave, valor) VALUES (?, 'margen_general', ?)
      ON CONFLICT (empresa_id, clave) DO UPDATE SET valor = excluded.valor`).run(empresaId, String(general))
    const upd = db.prepare('UPDATE categorias SET margen = ? WHERE id = ? AND empresa_id = ?')
    for (const c of m.categorias) upd.run(validarMargen(c.margen), c.id, empresaId)
  })()
  return leerMargenes(db, empresaId)
}
