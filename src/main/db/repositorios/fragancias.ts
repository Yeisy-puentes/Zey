// Configuración de fragancias preparadas: esencias, porcentajes, tamaños, precios y frascos.
import type Database from 'better-sqlite3'
import type { ConfiguracionFragancias, Esencia, FormaFrasco, Frasco } from '@compartido/tipos'
import { LISTA_FORMAS } from '@compartido/formasFrasco'
import { leerConfiguracion } from './configuracion'

export function obtenerFragancias(db: Database.Database, empresaId: number): ConfiguracionFragancias {
  const esencias = db.prepare(`SELECT id, nombre, COALESCE(familia, '') AS familia, COALESCE(color, '#9B5DE5') AS color,
    ml_en_bodega AS mlEnBodega, capacidad_ml AS capacidadMl, costo_por_ml AS costoPorMl
    FROM esencias WHERE empresa_id = ? ORDER BY id`).all(empresaId) as Esencia[]
  const porcentajes = db.prepare("SELECT id, valor, COALESCE(nombre, '') AS nombre FROM porcentajes WHERE empresa_id = ? ORDER BY valor").all(empresaId) as ConfiguracionFragancias['porcentajes']
  const tamanos = db.prepare('SELECT id, ml FROM tamanos WHERE empresa_id = ? ORDER BY ml').all(empresaId) as ConfiguracionFragancias['tamanos']
  const filas = db.prepare(`SELECT pf.tamano_id AS t, pf.porcentaje_id AS p, pf.precio FROM precios_fragancia pf
    JOIN tamanos t ON t.id = pf.tamano_id WHERE t.empresa_id = ?`).all(empresaId) as { t: number; p: number; precio: number }[]
  const precios: Record<string, number> = {}
  for (const f of filas) precios[`${f.t}-${f.p}`] = f.precio
  const frascos = db.prepare(`SELECT id, nombre, forma, costo, valor_extra AS valorExtra, stock
    FROM frascos WHERE empresa_id = ? ORDER BY id`).all(empresaId) as Frasco[]
  const costoMlAlcohol = parseInt(leerConfiguracion(db, empresaId, 'costo_ml_alcohol') ?? '40', 10) || 0
  return { esencias, porcentajes, tamanos, precios, frascos, costoMlAlcohol }
}

const entero = (v: number, campo: string): number => {
  if (!Number.isInteger(v) || v < 0) throw new Error(`${campo} debe ser un número entero sin negativos.`)
  return v
}

export function guardarEsencia(db: Database.Database, empresaId: number, e: Omit<Esencia, 'id'> & { id?: number }): void {
  if (!e.nombre.trim()) throw new Error('Escribe el nombre de la esencia.')
  entero(e.mlEnBodega, 'Los ml en bodega'); entero(e.costoPorMl, 'El costo por ml')
  if (!Number.isInteger(e.capacidadMl) || e.capacidadMl <= 0) throw new Error('La capacidad debe ser mayor que cero.')
  const v = [e.nombre.trim(), e.familia.trim(), e.color, e.mlEnBodega, e.capacidadMl, e.costoPorMl]
  if (e.id) {
    db.prepare(`UPDATE esencias SET nombre = ?, familia = ?, color = ?, ml_en_bodega = ?, capacidad_ml = ?, costo_por_ml = ?
      WHERE id = ? AND empresa_id = ?`).run(...v, e.id, empresaId)
  } else {
    db.prepare(`INSERT INTO esencias (nombre, familia, color, ml_en_bodega, capacidad_ml, costo_por_ml, empresa_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(...v, empresaId)
  }
}

export function guardarFrasco(db: Database.Database, empresaId: number, f: Omit<Frasco, 'id'> & { id?: number }): void {
  if (!f.nombre.trim()) throw new Error('Escribe el nombre del frasco.')
  if (!LISTA_FORMAS.includes(f.forma as FormaFrasco)) throw new Error('Elige una forma de frasco válida.')
  entero(f.costo, 'El costo'); entero(f.valorExtra, 'Lo que suma al precio'); entero(f.stock, 'El stock')
  const v = [f.nombre.trim(), f.forma, f.costo, f.valorExtra, f.stock]
  if (f.id) {
    db.prepare('UPDATE frascos SET nombre = ?, forma = ?, costo = ?, valor_extra = ?, stock = ? WHERE id = ? AND empresa_id = ?').run(...v, f.id, empresaId)
  } else {
    db.prepare('INSERT INTO frascos (nombre, forma, costo, valor_extra, stock, empresa_id) VALUES (?, ?, ?, ?, ?, ?)').run(...v, empresaId)
  }
}

function perteneceTamano(db: Database.Database, empresaId: number, tamanoId: number): boolean {
  return !!db.prepare('SELECT 1 FROM tamanos WHERE id = ? AND empresa_id = ?').get(tamanoId, empresaId)
}

export function guardarPrecio(db: Database.Database, empresaId: number, tamanoId: number, porcentajeId: number, precio: number): void {
  entero(precio, 'El precio')
  if (!perteneceTamano(db, empresaId, tamanoId)) throw new Error('Ese tamaño no existe.')
  db.prepare(`INSERT INTO precios_fragancia (tamano_id, porcentaje_id, precio) VALUES (?, ?, ?)
    ON CONFLICT (tamano_id, porcentaje_id) DO UPDATE SET precio = excluded.precio`).run(tamanoId, porcentajeId, precio)
}

/** Agrega un porcentaje con sus precios sugeridos (uno por tamaño). */
export function agregarPorcentaje(db: Database.Database, empresaId: number, valor: number, nombre: string, precios: { tamanoId: number; precio: number }[]): void {
  if (!Number.isInteger(valor) || valor < 1 || valor > 100) throw new Error('El porcentaje debe estar entre 1 y 100.')
  if (db.prepare('SELECT 1 FROM porcentajes WHERE empresa_id = ? AND valor = ?').get(empresaId, valor)) throw new Error(`Ya existe el ${valor} %.`)
  db.transaction(() => {
    const id = Number(db.prepare('INSERT INTO porcentajes (empresa_id, valor, nombre) VALUES (?, ?, ?)').run(empresaId, valor, nombre).lastInsertRowid)
    for (const p of precios) guardarPrecio(db, empresaId, p.tamanoId, id, p.precio)
  })()
}

/** Agrega un tamaño con sus precios sugeridos (uno por porcentaje). */
export function agregarTamano(db: Database.Database, empresaId: number, ml: number, precios: { porcentajeId: number; precio: number }[]): void {
  if (!Number.isInteger(ml) || ml <= 0 || ml > 1000) throw new Error('El tamaño debe estar entre 1 y 1000 ml.')
  if (db.prepare('SELECT 1 FROM tamanos WHERE empresa_id = ? AND ml = ?').get(empresaId, ml)) throw new Error(`Ya existe el tamaño de ${ml} ml.`)
  db.transaction(() => {
    const id = Number(db.prepare('INSERT INTO tamanos (empresa_id, ml) VALUES (?, ?)').run(empresaId, ml).lastInsertRowid)
    for (const p of precios) guardarPrecio(db, empresaId, id, p.porcentajeId, p.precio)
  })()
}
