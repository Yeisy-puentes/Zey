// Configuración de fragancias preparadas: esencias, porcentajes, tamaños, precios y frascos.
import type Database from 'better-sqlite3'
import type { ConfiguracionFragancias, Esencia, FormaFrasco, Frasco } from '@compartido/tipos'
import { LISTA_FORMAS } from '@compartido/formasFrasco'
import { leerConfiguracion } from './configuracion'
import { ajustarExistencias, crearProductoDeInsumo } from './inventario'

export function obtenerFragancias(db: Database.Database, empresaId: number): ConfiguracionFragancias {
  // El stock (ml) y el costo por ml viven en el producto enlazado.
  const esencias = db.prepare(`SELECT e.id, e.nombre, COALESCE(e.familia, '') AS familia, COALESCE(e.color, '#9B5DE5') AS color,
    p.existencias AS mlEnBodega, e.capacidad_ml AS capacidadMl, p.costo AS costoPorMl
    FROM esencias e JOIN productos p ON p.id = e.producto_id WHERE e.empresa_id = ? ORDER BY e.id`).all(empresaId) as Esencia[]
  const porcentajes = db.prepare("SELECT id, valor, COALESCE(nombre, '') AS nombre FROM porcentajes WHERE empresa_id = ? ORDER BY valor").all(empresaId) as ConfiguracionFragancias['porcentajes']
  const tamanos = db.prepare('SELECT id, ml FROM tamanos WHERE empresa_id = ? ORDER BY ml').all(empresaId) as ConfiguracionFragancias['tamanos']
  const filas = db.prepare(`SELECT pf.tamano_id AS t, pf.porcentaje_id AS p, pf.precio FROM precios_fragancia pf
    JOIN tamanos t ON t.id = pf.tamano_id WHERE t.empresa_id = ?`).all(empresaId) as { t: number; p: number; precio: number }[]
  const precios: Record<string, number> = {}
  for (const f of filas) precios[`${f.t}-${f.p}`] = f.precio
  const frascos = db.prepare(`SELECT f.id, f.nombre, f.forma, p.costo, f.valor_extra AS valorExtra, p.existencias AS stock
    FROM frascos f JOIN productos p ON p.id = f.producto_id WHERE f.empresa_id = ? ORDER BY f.id`).all(empresaId) as Frasco[]
  const costoMlAlcohol = parseInt(leerConfiguracion(db, empresaId, 'costo_ml_alcohol') ?? '40', 10) || 0
  return { esencias, porcentajes, tamanos, precios, frascos, costoMlAlcohol }
}

const entero = (v: number, campo: string): number => {
  if (!Number.isInteger(v) || v < 0) throw new Error(`${campo} debe ser un número entero sin negativos.`)
  return v
}

export function guardarEsencia(db: Database.Database, empresaId: number, usuarioId: number | null, e: Omit<Esencia, 'id'> & { id?: number }): void {
  if (!e.nombre.trim()) throw new Error('Escribe el nombre de la esencia.')
  entero(e.mlEnBodega, 'Los ml en bodega'); entero(e.costoPorMl, 'El costo por ml')
  if (!Number.isInteger(e.capacidadMl) || e.capacidadMl <= 0) throw new Error('La capacidad debe ser mayor que cero.')
  const nombre = e.nombre.trim()
  db.transaction(() => {
    if (e.id) {
      const actual = db.prepare('SELECT producto_id AS productoId FROM esencias WHERE id = ? AND empresa_id = ?').get(e.id, empresaId) as { productoId: number } | undefined
      if (!actual) throw new Error('Esa esencia no existe.')
      db.prepare('UPDATE esencias SET nombre = ?, familia = ?, color = ?, capacidad_ml = ? WHERE id = ?').run(nombre, e.familia.trim(), e.color, e.capacidadMl, e.id)
      db.prepare('UPDATE productos SET nombre = ?, costo = ? WHERE id = ?').run(nombre, e.costoPorMl, actual.productoId)
      ajustarExistencias(db, empresaId, usuarioId, actual.productoId, e.mlEnBodega, 'Ajuste desde Fragancias')
    } else {
      const productoId = crearProductoDeInsumo(db, empresaId, usuarioId, { nombre, clave: 'esencia', costo: e.costoPorMl, existencias: e.mlEnBodega })
      db.prepare('INSERT INTO esencias (nombre, familia, color, capacidad_ml, producto_id, empresa_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(nombre, e.familia.trim(), e.color, e.capacidadMl, productoId, empresaId)
    }
  })()
}

export function guardarFrasco(db: Database.Database, empresaId: number, usuarioId: number | null, f: Omit<Frasco, 'id'> & { id?: number }): void {
  if (!f.nombre.trim()) throw new Error('Escribe el nombre del frasco.')
  if (!LISTA_FORMAS.includes(f.forma as FormaFrasco)) throw new Error('Elige una forma de frasco válida.')
  entero(f.costo, 'El costo'); entero(f.valorExtra, 'Lo que suma al precio'); entero(f.stock, 'El stock')
  const nombre = f.nombre.trim()
  db.transaction(() => {
    if (f.id) {
      const actual = db.prepare('SELECT producto_id AS productoId FROM frascos WHERE id = ? AND empresa_id = ?').get(f.id, empresaId) as { productoId: number } | undefined
      if (!actual) throw new Error('Ese frasco no existe.')
      db.prepare('UPDATE frascos SET nombre = ?, forma = ?, valor_extra = ? WHERE id = ?').run(nombre, f.forma, f.valorExtra, f.id)
      db.prepare('UPDATE productos SET nombre = ?, costo = ? WHERE id = ?').run(nombre, f.costo, actual.productoId)
      ajustarExistencias(db, empresaId, usuarioId, actual.productoId, f.stock, 'Ajuste desde Fragancias')
    } else {
      const productoId = crearProductoDeInsumo(db, empresaId, usuarioId, { nombre, clave: 'envase', costo: f.costo, existencias: f.stock })
      db.prepare('INSERT INTO frascos (nombre, forma, valor_extra, producto_id, empresa_id) VALUES (?, ?, ?, ?, ?)').run(nombre, f.forma, f.valorExtra, productoId, empresaId)
    }
  })()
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
