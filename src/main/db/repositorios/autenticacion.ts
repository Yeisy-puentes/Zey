// Inicio de sesión y asistente de primer uso.
import type Database from 'better-sqlite3'
import type { DatosAsistente, EstadoInicio, NombreTema, Sesion } from '@compartido/tipos'
import { PERMISOS, esPermiso } from '@compartido/permisos'
import { cifrarClave, tieneClave, verificarClave } from '../../clave'
import { obtenerSesion } from '../../sesion'
import { guardarConfiguracion, leerConfiguracion } from './configuracion'
import { moduloFragancias } from './inventario'
import { listarEmpresasInicio } from './empresa'

const TEMAS: NombreTema[] = ['morado', 'electrico', 'oceano', 'energia', 'claro']

/** Hace falta el asistente mientras ningún usuario activo tenga contraseña. */
export function necesitaAsistente(db: Database.Database): boolean {
  const filas = db.prepare('SELECT clave_hash AS h FROM usuarios WHERE activo = 1').all() as { h: string }[]
  return !filas.some((f) => tieneClave(f.h))
}

export function estadoInicio(db: Database.Database): EstadoInicio {
  const empresas = listarEmpresasInicio(db)
  const sesion = obtenerSesion()
  const empresaTema = sesion?.empresa.id ?? empresas[0]?.id ?? 1
  const t = leerConfiguracion(db, empresaTema, 'tema') as NombreTema | null
  return { necesitaAsistente: necesitaAsistente(db), sesion, empresas, tema: t && TEMAS.includes(t) ? t : 'morado' }
}

/** Arma la sesión de una persona en una empresa (con su rol y permisos en esa empresa). */
export function cargarSesion(db: Database.Database, usuarioId: number, empresaId: number): Sesion {
  const u = db.prepare(`SELECT u.id, u.nombre, u.usuario, e.id AS empresaId, e.nombre AS empresa, COALESCE(r.nombre, '') AS rol, a.rol_id AS rolId
    FROM accesos a JOIN usuarios u ON u.id = a.usuario_id JOIN empresas e ON e.id = a.empresa_id LEFT JOIN roles r ON r.id = a.rol_id
    WHERE a.usuario_id = ? AND a.empresa_id = ? AND a.activo = 1 AND u.activo = 1`)
    .get(usuarioId, empresaId) as { id: number; nombre: string; usuario: string; empresaId: number; empresa: string; rol: string; rolId: number | null } | undefined
  if (!u) throw new Error('No tienes acceso a esa empresa.')
  const permisos = (db.prepare('SELECT permiso FROM permisos_rol WHERE rol_id = ?').all(u.rolId) as { permiso: string }[])
    .map((p) => p.permiso).filter(esPermiso)
  return {
    usuario: { id: u.id, nombre: u.nombre, usuario: u.usuario },
    empresa: { id: u.empresaId, nombre: u.empresa },
    rol: u.rol,
    permisos,
    empresas: empresasDe(db, usuarioId),
    modulos: { fragancias: moduloFragancias(db, u.empresaId) }
  }
}

/** Empresas a las que la persona tiene acceso activo. */
export function empresasDe(db: Database.Database, usuarioId: number): { id: number; nombre: string }[] {
  return db.prepare('SELECT e.id, e.nombre FROM accesos a JOIN empresas e ON e.id = a.empresa_id WHERE a.usuario_id = ? AND a.activo = 1 ORDER BY e.id')
    .all(usuarioId) as { id: number; nombre: string }[]
}

export function iniciarSesion(db: Database.Database, empresaId: number, usuario: string, clave: string): Sesion {
  const u = db.prepare(`SELECT u.id, u.clave_hash AS hash FROM usuarios u JOIN accesos a ON a.usuario_id = u.id AND a.empresa_id = ?
    WHERE lower(u.usuario) = lower(?) AND u.activo = 1 AND a.activo = 1`).get(empresaId, usuario.trim()) as { id: number; hash: string } | undefined
  // Mismo mensaje si no existe, si no tiene acceso a esa empresa o si la contraseña no coincide (no revela qué usuarios hay).
  if (!u || !verificarClave(clave, u.hash)) throw new Error('Usuario o contraseña incorrectos.')
  return cargarSesion(db, u.id, empresaId)
}

/** Asistente de primer uso: empresa, categorías, primer administrador y tema. Devuelve la sesión del administrador. */
export function completarAsistente(db: Database.Database, d: DatosAsistente): Sesion {
  if (!necesitaAsistente(db)) throw new Error('Zey ya está configurada. Inicia sesión.')
  if (!d.empresa.trim()) throw new Error('Escribe el nombre de tu empresa.')
  if (!d.nombre.trim()) throw new Error('Escribe tu nombre.')
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(d.usuario.trim())) throw new Error('El usuario debe tener de 3 a 30 letras o números, sin espacios.')
  const hash = cifrarClave(d.clave)
  if (!TEMAS.includes(d.tema)) throw new Error('Elige un tema.')
  const empresaId = (db.prepare('SELECT id FROM empresas ORDER BY id LIMIT 1').get() as { id: number }).id

  const usuarioId = db.transaction(() => {
    db.prepare('UPDATE empresas SET nombre = ?, tipo = ? WHERE id = ?').run(d.empresa.trim(), d.tipo.trim() || 'Tienda', empresaId)
    guardarConfiguracion(db, empresaId, 'tema', d.tema)
    if (!d.ejemplo) borrarDatosDeEjemplo(db, empresaId)

    // Categorías: se quitan las que se borraron (si no tienen productos), se renombran y se crean las nuevas.
    const actuales = db.prepare('SELECT id FROM categorias WHERE empresa_id = ?').all(empresaId) as { id: number }[]
    const quedan = new Set(d.categorias.filter((c) => c.id).map((c) => c.id))
    for (const c of actuales) {
      if (quedan.has(c.id)) continue
      const usados = (db.prepare('SELECT COUNT(*) AS n FROM productos WHERE categoria_id = ?').get(c.id) as { n: number }).n
      if (usados === 0) db.prepare('DELETE FROM categorias WHERE id = ?').run(c.id)
    }
    for (const c of d.categorias) {
      if (!c.nombre.trim()) continue
      if (c.id) db.prepare('UPDATE categorias SET nombre = ?, color = ? WHERE id = ? AND empresa_id = ?').run(c.nombre.trim(), c.color, c.id, empresaId)
      else db.prepare('INSERT INTO categorias (empresa_id, nombre, color) VALUES (?, ?, ?)').run(empresaId, c.nombre.trim(), c.color)
    }

    // Primer administrador: se reutiliza el usuario inicial si existe; si no, se crea.
    const rolAdmin = (db.prepare("SELECT id FROM roles WHERE empresa_id = ? AND nombre = 'Administrador'").get(empresaId) as { id: number } | undefined)?.id
      ?? Number(db.prepare("INSERT INTO roles (empresa_id, nombre) VALUES (?, 'Administrador')").run(empresaId).lastInsertRowid)
    // El administrador siempre tiene todos los permisos.
    for (const p of PERMISOS) db.prepare('INSERT OR IGNORE INTO permisos_rol (rol_id, permiso) VALUES (?, ?)').run(rolAdmin, p)
    const ocupado = db.prepare('SELECT id FROM usuarios WHERE lower(usuario) = lower(?)').get(d.usuario.trim()) as { id: number } | undefined
    const inicial = db.prepare('SELECT id FROM usuarios WHERE empresa_id = ? ORDER BY id LIMIT 1').get(empresaId) as { id: number } | undefined
    if (ocupado && ocupado.id !== inicial?.id) throw new Error('Ese usuario ya existe. Elige otro.')
    let id: number
    if (inicial) {
      db.prepare('UPDATE usuarios SET nombre = ?, usuario = ?, clave_hash = ?, rol_id = ?, activo = 1 WHERE id = ?')
        .run(d.nombre.trim(), d.usuario.trim(), hash, rolAdmin, inicial.id)
      id = inicial.id
    } else {
      id = Number(db.prepare('INSERT INTO usuarios (empresa_id, rol_id, nombre, usuario, clave_hash) VALUES (?, ?, ?, ?, ?)')
        .run(empresaId, rolAdmin, d.nombre.trim(), d.usuario.trim(), hash).lastInsertRowid)
    }
    db.prepare(`INSERT INTO accesos (usuario_id, empresa_id, rol_id, activo) VALUES (?, ?, ?, 1)
      ON CONFLICT (usuario_id, empresa_id) DO UPDATE SET rol_id = excluded.rol_id, activo = 1`).run(id, empresaId, rolAdmin)
    return id
  })()
  return cargarSesion(db, usuarioId, empresaId)
}

/**
 * Empezar desde cero: quita el inventario, las fragancias, los proveedores, los empleados y las promociones de ejemplo.
 * Solo se usa en el asistente de primer uso, cuando todavía no puede haber ventas reales.
 * Se conservan las categorías (las eligió la persona en el asistente) y la tabla de precios de fragancias como plantilla vacía de existencias.
 */
export function borrarDatosDeEjemplo(db: Database.Database, empresaId: number): void {
  const ventas = (db.prepare('SELECT COUNT(*) AS n FROM ventas WHERE empresa_id = ?').get(empresaId) as { n: number }).n
  if (ventas > 0) throw new Error('Esta empresa ya tiene ventas: no se borran datos.')
  db.prepare('DELETE FROM movimientos_inventario WHERE empresa_id = ?').run(empresaId)
  db.prepare('UPDATE ordenes_compra SET factura_id = NULL WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM detalle_factura WHERE factura_id IN (SELECT id FROM facturas_compra WHERE empresa_id = ?)').run(empresaId)
  db.prepare('DELETE FROM facturas_compra WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM detalle_orden WHERE orden_id IN (SELECT id FROM ordenes_compra WHERE empresa_id = ?)').run(empresaId)
  db.prepare('DELETE FROM ordenes_compra WHERE empresa_id = ?').run(empresaId)
  // Primero esencias y frascos: apuntan a su producto.
  db.prepare('DELETE FROM esencias WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM frascos WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM productos WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM proveedores WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM promociones WHERE empresa_id = ?').run(empresaId)
  db.prepare('DELETE FROM pagos_nomina WHERE empleado_id IN (SELECT id FROM empleados WHERE empresa_id = ?)').run(empresaId)
  db.prepare('DELETE FROM empleados WHERE empresa_id = ?').run(empresaId)
}
