// Roles con permisos y usuarios (Ajustes · Roles y usuarios).
import type Database from 'better-sqlite3'
import type { DatosUsuario, Rol, Usuario } from '@compartido/tipos'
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

/** Evita quedarse sin nadie que pueda entrar a Ajustes. */
function verificarQueQuedeAdministrador(db: Database.Database, empresaId: number): void {
  const filas = db.prepare(`SELECT u.clave_hash AS h FROM usuarios u JOIN permisos_rol p ON p.rol_id = u.rol_id AND p.permiso = 'ajustes'
    WHERE u.empresa_id = ? AND u.activo = 1`).all(empresaId) as { h: string }[]
  if (!filas.some((f) => tieneClave(f.h))) throw new Error('Debe quedar al menos un usuario activo con permiso de Ajustes.')
}

export function cambiarPermiso(db: Database.Database, empresaId: number, rolId: number, permiso: string, activo: boolean): void {
  if (!esPermiso(permiso)) throw new Error('Ese permiso no existe.')
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ? AND empresa_id = ?').get(rolId, empresaId)) throw new Error('Ese rol no existe.')
  db.transaction(() => {
    if (activo) db.prepare('INSERT OR IGNORE INTO permisos_rol (rol_id, permiso) VALUES (?, ?)').run(rolId, permiso)
    else db.prepare('DELETE FROM permisos_rol WHERE rol_id = ? AND permiso = ?').run(rolId, permiso)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

export function listarUsuarios(db: Database.Database, empresaId: number): Usuario[] {
  const filas = db.prepare('SELECT id, nombre, usuario, rol_id AS rolId, activo FROM usuarios WHERE empresa_id = ? ORDER BY id').all(empresaId) as (Omit<Usuario, 'activo'> & { activo: number })[]
  return filas.map((u) => ({ ...u, activo: !!u.activo }))
}

const USUARIO_VALIDO = /^[a-zA-Z0-9._-]{3,30}$/

export function crearUsuario(db: Database.Database, empresaId: number, d: DatosUsuario): Usuario {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre de la persona.')
  if (!USUARIO_VALIDO.test(d.usuario.trim())) throw new Error('El usuario debe tener de 3 a 30 letras o números, sin espacios.')
  if (db.prepare('SELECT 1 FROM usuarios WHERE lower(usuario) = lower(?)').get(d.usuario.trim())) throw new Error('Ese usuario ya existe. Elige otro.')
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ? AND empresa_id = ?').get(d.rolId, empresaId)) throw new Error('Elige un rol.')
  const hash = cifrarClave(d.clave)
  const id = Number(db.prepare('INSERT INTO usuarios (empresa_id, rol_id, nombre, usuario, clave_hash) VALUES (?, ?, ?, ?, ?)')
    .run(empresaId, d.rolId, d.nombre.trim(), d.usuario.trim(), hash).lastInsertRowid)
  return { id, nombre: d.nombre.trim(), usuario: d.usuario.trim(), rolId: d.rolId, activo: true }
}

function exigirUsuario(db: Database.Database, empresaId: number, id: number): void {
  if (!db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND empresa_id = ?').get(id, empresaId)) throw new Error('Ese usuario no existe.')
}

export function cambiarRolUsuario(db: Database.Database, empresaId: number, id: number, rolId: number): void {
  exigirUsuario(db, empresaId, id)
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ? AND empresa_id = ?').get(rolId, empresaId)) throw new Error('Ese rol no existe.')
  db.transaction(() => {
    db.prepare('UPDATE usuarios SET rol_id = ? WHERE id = ?').run(rolId, id)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

export function cambiarActivoUsuario(db: Database.Database, empresaId: number, id: number, activo: boolean, usuarioActual: number): void {
  exigirUsuario(db, empresaId, id)
  if (!activo && id === usuarioActual) throw new Error('No puedes desactivar tu propio usuario.')
  db.transaction(() => {
    db.prepare('UPDATE usuarios SET activo = ? WHERE id = ?').run(activo ? 1 : 0, id)
    verificarQueQuedeAdministrador(db, empresaId)
  })()
}

export function cambiarClaveUsuario(db: Database.Database, empresaId: number, id: number, clave: string): void {
  exigirUsuario(db, empresaId, id)
  db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(cifrarClave(clave), id)
}
