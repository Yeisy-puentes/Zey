// Roles con permisos y usuarios de cada empresa (Ajustes · Roles y usuarios).
// Una persona tiene una sola contraseña y un acceso por empresa, con su propio rol y estado.
import type Database from 'better-sqlite3'
import type { DatosUsuario, Rol, Usuario, UsuarioDisponible } from '@compartido/tipos'
import { esPermiso } from '@compartido/permisos'
import { cifrarClave, tieneClave } from '../../clave'

export function listarRoles(db: Database.Database, empresaId: number): Rol[] {
  const roles = db.prepare('SELECT id, nombre FROM roles WHERE empresa_id = ? ORDER BY id').all(empresaId) as { id: number; nombre: string }[]
  const permiso = db.prepare('SELECT permiso FROM permisos_rol WHERE rol_id = ?')
  return roles.map((r) => ({ ...r, permisos: (permiso.all(r.id) as { permiso: string }[]).map((p) => p.permiso) }))
}

export function crearRol(db: Database.Database, empresaId: number, nombre: string): Rol {
  const n = nombre.trim()
  if (!n) throw new Error('Escribe el nombre del rol.')
  if (db.prepare('SELECT 1 FROM roles WHERE empresa_id = ? AND lower(nombre) = lower(?)').get(empresaId, n)) throw new Error('Ya existe un rol con ese nombre.')
  const id = Number(db.prepare('INSERT INTO roles (empresa_id, nombre) VALUES (?, ?)').run(empresaId, n).lastInsertRowid)
  return { id, nombre: n, permisos: [] }
}

/** Evita quedarse sin nadie que pueda entrar a Ajustes en esta empresa. */
function verificarQueQuedeAdministrador(db: Database.Database, empresaId: number): void {
  const filas = db.prepare(`SELECT u.clave_hash AS h FROM accesos a JOIN usuarios u ON u.id = a.usuario_id
    JOIN permisos_rol p ON p.rol_id = a.rol_id AND p.permiso = 'ajustes'
    WHERE a.empresa_id = ? AND a.activo = 1 AND u.activo = 1`).all(empresaId) as { h: string }[]
  if (!filas.some((f) => tieneClave(f.h))) throw new Error('Debe quedar al menos un usuario activo con permiso de Ajustes.')
}

function exigirRol(db: Database.Database, empresaId: number, rolId: number): void {
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ? AND empresa_id = ?').get(rolId, empresaId)) throw new Error('Ese rol no existe.')
}

export function cambiarPermiso(db: Database.Database, empresaId: number, rolId: number, permiso: string, activo: boolean): void {
  if (!esPermiso(permiso)) throw new Error('Ese permiso no existe.')
  exigirRol(db, empresaId, rolId)
  db.transaction(() => {
    if (activo) db.prepare('INSERT OR IGNORE INTO permisos_rol (rol_id, permiso) VALUES (?, ?)').run(rolId, permiso)
    else db.prepare('DELETE FROM permisos_rol WHERE rol_id = ? AND permiso = ?').run(rolId, permiso)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

/** Usuarios con acceso a esta empresa (el rol y el estado son los de esta empresa). */
export function listarUsuarios(db: Database.Database, empresaId: number): Usuario[] {
  const filas = db.prepare(`SELECT u.id, u.nombre, u.usuario, a.rol_id AS rolId, a.activo FROM accesos a JOIN usuarios u ON u.id = a.usuario_id
    WHERE a.empresa_id = ? ORDER BY u.id`).all(empresaId) as (Omit<Usuario, 'activo'> & { activo: number })[]
  return filas.map((u) => ({ ...u, activo: !!u.activo }))
}

const USUARIO_VALIDO = /^[a-zA-Z0-9._-]{3,30}$/

export function crearUsuario(db: Database.Database, empresaId: number, d: DatosUsuario): Usuario {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre de la persona.')
  if (!USUARIO_VALIDO.test(d.usuario.trim())) throw new Error('El usuario debe tener de 3 a 30 letras o números, sin espacios.')
  if (db.prepare('SELECT 1 FROM usuarios WHERE lower(usuario) = lower(?)').get(d.usuario.trim())) throw new Error('Ese usuario ya existe. Elige otro.')
  exigirRol(db, empresaId, d.rolId)
  const hash = cifrarClave(d.clave)
  const id = db.transaction(() => {
    const nuevo = Number(db.prepare('INSERT INTO usuarios (empresa_id, rol_id, nombre, usuario, clave_hash) VALUES (?, ?, ?, ?, ?)')
      .run(empresaId, d.rolId, d.nombre.trim(), d.usuario.trim(), hash).lastInsertRowid)
    db.prepare('INSERT INTO accesos (usuario_id, empresa_id, rol_id) VALUES (?, ?, ?)').run(nuevo, empresaId, d.rolId)
    return nuevo
  })()
  return { id, nombre: d.nombre.trim(), usuario: d.usuario.trim(), rolId: d.rolId, activo: true }
}

/**
 * Personas de otras empresas a las que se puede dar acceso a esta.
 * Solo se ven las de empresas donde quien pregunta también tiene permiso de Ajustes (así nadie ve el equipo de otra empresa).
 */
export function usuariosDisponibles(db: Database.Database, empresaId: number, quienPregunta: number): UsuarioDisponible[] {
  return db.prepare(`SELECT u.id, u.nombre, u.usuario, GROUP_CONCAT(e.nombre, ', ') AS empresas
    FROM usuarios u JOIN accesos a ON a.usuario_id = u.id JOIN empresas e ON e.id = a.empresa_id
    WHERE u.activo = 1 AND a.empresa_id IN (
      SELECT a2.empresa_id FROM accesos a2 JOIN permisos_rol p ON p.rol_id = a2.rol_id AND p.permiso = 'ajustes'
      WHERE a2.usuario_id = ? AND a2.activo = 1)
    AND u.id NOT IN (SELECT usuario_id FROM accesos WHERE empresa_id = ?)
    GROUP BY u.id ORDER BY u.nombre`).all(quienPregunta, empresaId) as UsuarioDisponible[]
}

/** Da acceso a esta empresa a una persona que ya existe en otra (con su misma contraseña). */
export function darAcceso(db: Database.Database, empresaId: number, quienPregunta: number, usuarioId: number, rolId: number): Usuario {
  if (!usuariosDisponibles(db, empresaId, quienPregunta).some((u) => u.id === usuarioId)) throw new Error('No puedes darle acceso a esa persona.')
  exigirRol(db, empresaId, rolId)
  db.prepare('INSERT INTO accesos (usuario_id, empresa_id, rol_id) VALUES (?, ?, ?)').run(usuarioId, empresaId, rolId)
  return listarUsuarios(db, empresaId).find((u) => u.id === usuarioId)!
}

function exigirAcceso(db: Database.Database, empresaId: number, id: number): void {
  if (!db.prepare('SELECT 1 FROM accesos WHERE usuario_id = ? AND empresa_id = ?').get(id, empresaId)) throw new Error('Ese usuario no existe en esta empresa.')
}

export function cambiarRolUsuario(db: Database.Database, empresaId: number, id: number, rolId: number): void {
  exigirAcceso(db, empresaId, id)
  exigirRol(db, empresaId, rolId)
  db.transaction(() => {
    db.prepare('UPDATE accesos SET rol_id = ? WHERE usuario_id = ? AND empresa_id = ?').run(rolId, id, empresaId)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

/** Desactivar quita el acceso a esta empresa (si la persona está en otras, allá sigue entrando). */
export function cambiarActivoUsuario(db: Database.Database, empresaId: number, id: number, activo: boolean, usuarioActual: number): void {
  exigirAcceso(db, empresaId, id)
  if (!activo && id === usuarioActual) throw new Error('No puedes desactivar tu propio usuario.')
  db.transaction(() => {
    db.prepare('UPDATE accesos SET activo = ? WHERE usuario_id = ? AND empresa_id = ?').run(activo ? 1 : 0, id, empresaId)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

/**
 * Cambia la contraseña. Como la contraseña sirve en todas las empresas de esa persona, quien la cambia
 * debe tener permiso de Ajustes en todas ellas (si no, el administrador de una empresa podría entrar a otra).
 */
export function cambiarClaveUsuario(db: Database.Database, empresaId: number, quienPregunta: number, id: number, clave: string): void {
  exigirAcceso(db, empresaId, id)
  const sinPermiso = db.prepare(`SELECT e.nombre FROM accesos a JOIN empresas e ON e.id = a.empresa_id
    WHERE a.usuario_id = ? AND a.empresa_id NOT IN (
      SELECT a2.empresa_id FROM accesos a2 JOIN permisos_rol p ON p.rol_id = a2.rol_id AND p.permiso = 'ajustes'
      WHERE a2.usuario_id = ? AND a2.activo = 1)`).all(id, quienPregunta) as { nombre: string }[]
  if (sinPermiso.length) throw new Error(`Esta persona también entra a ${sinPermiso.map((x) => x.nombre).join(', ')}; solo quien administra esas empresas puede cambiarle la contraseña.`)
  db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(cifrarClave(clave), id)
}

/** ¿Tiene permiso de Ajustes en todas las empresas? (para lo que afecta a todas, como restaurar una copia). */
export function esAdministradorGeneral(db: Database.Database, usuarioId: number): boolean {
  const total = (db.prepare('SELECT COUNT(*) AS n FROM empresas').get() as { n: number }).n
  const conAjustes = (db.prepare(`SELECT COUNT(DISTINCT a.empresa_id) AS n FROM accesos a JOIN permisos_rol p ON p.rol_id = a.rol_id AND p.permiso = 'ajustes'
    WHERE a.usuario_id = ? AND a.activo = 1`).get(usuarioId) as { n: number }).n
  return total > 0 && conAjustes === total
}
