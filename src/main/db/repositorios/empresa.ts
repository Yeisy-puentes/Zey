// Datos de la empresa (Ajustes · Empresa) y su logo.
import type Database from 'better-sqlite3'
import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'fs'
import { extname, join } from 'path'
import type { DatosEmpresa, DatosNuevaEmpresa, Empresa, EmpresaInicio } from '@compartido/tipos'
import { guardarConfiguracion, leerConfiguracion } from './configuracion'
import { crearProductoDeInsumo, prepararEmpresa } from './inventario'

const TIPOS_IMAGEN: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }
const MAXIMO_LOGO = 2 * 1024 * 1024

/** Lee el logo guardado y lo devuelve como data URL (la interfaz no tiene acceso a archivos). */
export function leerLogo(ruta: string | null): string | null {
  if (!ruta || !existsSync(ruta)) return null
  const tipo = TIPOS_IMAGEN[extname(ruta).toLowerCase()]
  if (!tipo) return null
  return `data:${tipo};base64,${readFileSync(ruta).toString('base64')}`
}

/** Copia la imagen elegida a la carpeta de datos de Zey y la deja como logo de la empresa. */
export function guardarLogo(db: Database.Database, empresaId: number, origen: string): string | null {
  const ext = extname(origen).toLowerCase()
  if (!TIPOS_IMAGEN[ext]) throw new Error('El logo debe ser PNG o JPG.')
  if (statSync(origen).size > MAXIMO_LOGO) throw new Error('El logo pesa más de 2 MB. Usa una imagen más liviana.')
  const carpeta = join(app.getPath('userData'), 'logos')
  mkdirSync(carpeta, { recursive: true })
  const destino = join(carpeta, `empresa-${empresaId}-${Date.now()}${ext}`)
  copyFileSync(origen, destino)
  db.prepare('UPDATE empresas SET logo_ruta = ? WHERE id = ?').run(destino, empresaId)
  return leerLogo(destino)
}

export function obtenerEmpresa(db: Database.Database, empresaId: number): Empresa {
  return db.prepare('SELECT id, nombre FROM empresas WHERE id = ?').get(empresaId) as Empresa
}

export function listarEmpresasInicio(db: Database.Database): EmpresaInicio[] {
  const filas = db.prepare("SELECT id, nombre, COALESCE(tipo, 'Tienda') AS tipo, logo_ruta AS ruta FROM empresas ORDER BY id").all() as { id: number; nombre: string; tipo: string; ruta: string | null }[]
  return filas.map((f) => ({ id: f.id, nombre: f.nombre, tipo: f.tipo, logo: leerLogo(f.ruta) }))
}

export function obtenerDatosEmpresa(db: Database.Database, empresaId: number): DatosEmpresa {
  const f = db.prepare(`SELECT id, nombre, COALESCE(tipo, '') AS tipo, COALESCE(nit, '') AS nit, COALESCE(direccion, '') AS direccion,
    COALESCE(telefono, '') AS telefono, COALESCE(mensaje_recibo, '') AS mensajeRecibo, logo_ruta AS ruta FROM empresas WHERE id = ?`)
    .get(empresaId) as Omit<DatosEmpresa, 'logo' | 'impresora'> & { ruta: string | null }
  const { ruta, ...resto } = f
  return { ...resto, impresora: leerConfiguracion(db, empresaId, 'impresora') ?? 'Térmica 80 mm', logo: leerLogo(ruta) }
}

export function guardarDatosEmpresa(db: Database.Database, empresaId: number, d: Omit<DatosEmpresa, 'id' | 'logo'>): void {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre de la empresa.')
  db.transaction(() => {
    db.prepare('UPDATE empresas SET nombre = ?, tipo = ?, nit = ?, direccion = ?, telefono = ?, mensaje_recibo = ? WHERE id = ?')
      .run(d.nombre.trim(), d.tipo.trim(), d.nit.trim(), d.direccion.trim(), d.telefono.trim(), d.mensajeRecibo.trim(), empresaId)
    guardarConfiguracion(db, empresaId, 'impresora', d.impresora)
  })()
}

const ROLES_INICIALES: [string, string[]][] = [
  ['Administrador', ['vender', 'ver_productos', 'editar_productos', 'compras', 'informes', 'nomina', 'ajustes', 'anular_ventas', 'preparar_fragancias']],
  ['Vendedor', ['vender', 'ver_productos', 'preparar_fragancias']],
  ['Bodega', ['ver_productos', 'editar_productos', 'compras']],
  ['Contador', ['informes', 'nomina']]
]

/**
 * Crea una empresa nueva. Quien la crea queda como Administrador. Se le crean los 4 roles iniciales y,
 * si se pide, se copian las categorías y la configuración de fragancias de la empresa actual (sin inventario).
 */
export function crearEmpresa(db: Database.Database, desde: number, usuarioId: number, d: DatosNuevaEmpresa): number {
  const nombre = d.nombre.trim()
  if (!nombre) throw new Error('Escribe el nombre de la empresa.')
  if (db.prepare('SELECT 1 FROM empresas WHERE lower(nombre) = lower(?)').get(nombre)) throw new Error('Ya hay una empresa con ese nombre.')
  return db.transaction(() => {
    const id = Number(db.prepare("INSERT INTO empresas (nombre, tipo, mensaje_recibo) VALUES (?, ?, '¡Gracias por tu compra!')").run(nombre, d.tipo.trim() || 'Tienda').lastInsertRowid)
    const conf = db.prepare('INSERT INTO configuracion (empresa_id, clave, valor) VALUES (?, ?, ?)')
    conf.run(id, 'tema', leerConfiguracion(db, desde, 'tema') ?? 'morado')
    conf.run(id, 'costo_ml_alcohol', leerConfiguracion(db, desde, 'costo_ml_alcohol') ?? '40')
    prepararEmpresa(db, id, d.copiarFragancias || /^perfum/i.test(d.tipo.trim()))

    let rolAdmin = 0
    for (const [rol, permisos] of ROLES_INICIALES) {
      const r = Number(db.prepare('INSERT INTO roles (empresa_id, nombre) VALUES (?, ?)').run(id, rol).lastInsertRowid)
      if (!rolAdmin) rolAdmin = r
      for (const p of permisos) db.prepare('INSERT INTO permisos_rol (rol_id, permiso) VALUES (?, ?)').run(r, p)
    }
    db.prepare('INSERT INTO accesos (usuario_id, empresa_id, rol_id) VALUES (?, ?, ?)').run(usuarioId, id, rolAdmin)

    if (d.copiarCategorias) {
      db.prepare('INSERT INTO categorias (empresa_id, nombre, color) SELECT ?, nombre, color FROM categorias WHERE empresa_id = ? ORDER BY id').run(id, desde)
    }
    if (d.copiarFragancias) {
      // Esencias y frascos se copian sin existencias: el inventario de cada empresa es suyo.
      const esencias = db.prepare('SELECT e.nombre, e.familia, e.color, e.capacidad_ml AS capacidad, p.costo FROM esencias e JOIN productos p ON p.id = e.producto_id WHERE e.empresa_id = ? ORDER BY e.id')
        .all(desde) as { nombre: string; familia: string | null; color: string | null; capacidad: number; costo: number }[]
      for (const e of esencias) {
        const productoId = crearProductoDeInsumo(db, id, usuarioId, { nombre: e.nombre, clave: 'esencia', costo: e.costo, existencias: 0 })
        db.prepare('INSERT INTO esencias (empresa_id, nombre, familia, color, capacidad_ml, producto_id) VALUES (?, ?, ?, ?, ?, ?)').run(id, e.nombre, e.familia, e.color, e.capacidad, productoId)
      }
      const frascos = db.prepare('SELECT f.nombre, f.forma, f.valor_extra AS extra, p.costo FROM frascos f JOIN productos p ON p.id = f.producto_id WHERE f.empresa_id = ? ORDER BY f.id')
        .all(desde) as { nombre: string; forma: string; extra: number; costo: number }[]
      for (const f of frascos) {
        const productoId = crearProductoDeInsumo(db, id, usuarioId, { nombre: f.nombre, clave: 'envase', costo: f.costo, existencias: 0 })
        db.prepare('INSERT INTO frascos (empresa_id, nombre, forma, valor_extra, producto_id) VALUES (?, ?, ?, ?, ?)').run(id, f.nombre, f.forma, f.extra, productoId)
      }
      const pct = new Map<number, number>()
      for (const p of db.prepare('SELECT id, valor, nombre FROM porcentajes WHERE empresa_id = ?').all(desde) as { id: number; valor: number; nombre: string }[]) {
        pct.set(p.id, Number(db.prepare('INSERT INTO porcentajes (empresa_id, valor, nombre) VALUES (?, ?, ?)').run(id, p.valor, p.nombre).lastInsertRowid))
      }
      const tam = new Map<number, number>()
      for (const t of db.prepare('SELECT id, ml FROM tamanos WHERE empresa_id = ?').all(desde) as { id: number; ml: number }[]) {
        tam.set(t.id, Number(db.prepare('INSERT INTO tamanos (empresa_id, ml) VALUES (?, ?)').run(id, t.ml).lastInsertRowid))
      }
      const precios = db.prepare('SELECT pf.tamano_id AS t, pf.porcentaje_id AS p, pf.precio FROM precios_fragancia pf JOIN tamanos t ON t.id = pf.tamano_id WHERE t.empresa_id = ?').all(desde) as { t: number; p: number; precio: number }[]
      for (const x of precios) {
        if (tam.has(x.t) && pct.has(x.p)) db.prepare('INSERT INTO precios_fragancia (tamano_id, porcentaje_id, precio) VALUES (?, ?, ?)').run(tam.get(x.t), pct.get(x.p), x.precio)
      }
    }
    return id
  })()
}
