// Código de recuperación: permite a quien administra todas las empresas ponerse una contraseña nueva
// si la olvidó. Hay un solo código por computador; se muestra una vez, se guarda solo su huella
// y cambia cada vez que se usa o se genera otro.
import type Database from 'better-sqlite3'
import { randomInt } from 'crypto'
import { cifrarClave, verificarClave } from '../../clave'
import { esAdministradorGeneral } from './usuarios'

// Sin 0/O, 1/I/L para que no se confundan al copiarlo a mano.
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const GRUPOS = 4
const POR_GRUPO = 4

/** Quita guiones, espacios y el "ZEY" inicial, y pasa a mayúsculas: así da igual cómo lo escriban. */
export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ZEY/, '')
}

export function tieneCodigoRecuperacion(db: Database.Database): boolean {
  return !!db.prepare('SELECT 1 FROM recuperacion WHERE id = 1').get()
}

/** Crea un código nuevo (el anterior deja de servir) y lo devuelve para mostrarlo una sola vez. */
export function crearCodigoRecuperacion(db: Database.Database): string {
  const grupos = Array.from({ length: GRUPOS }, () =>
    Array.from({ length: POR_GRUPO }, () => LETRAS[randomInt(LETRAS.length)]).join(''))
  const codigo = `ZEY-${grupos.join('-')}`
  db.prepare(`INSERT INTO recuperacion (id, codigo_hash, creado) VALUES (1, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET codigo_hash = excluded.codigo_hash, creado = excluded.creado`)
    .run(cifrarClave(normalizarCodigo(codigo)))
  return codigo
}

/**
 * Pone una contraseña nueva a quien administra, si el código es el correcto.
 * Devuelve el código nuevo (el usado ya no sirve) para que lo guarde.
 */
export function recuperarConCodigo(db: Database.Database, codigo: string, usuario: string, clave: string): string {
  const fila = db.prepare('SELECT codigo_hash AS hash FROM recuperacion WHERE id = 1').get() as { hash: string } | undefined
  const u = db.prepare('SELECT id FROM usuarios WHERE lower(usuario) = lower(?) AND activo = 1').get(usuario.trim()) as { id: number } | undefined
  // Mismo mensaje en todos los casos: no revela si el usuario existe ni si el código está bien.
  if (!fila || !u || !verificarClave(normalizarCodigo(codigo), fila.hash) || !esAdministradorGeneral(db, u.id)) {
    throw new Error('El código o el usuario no coinciden. Revisa el código y escribe el usuario de quien administra.')
  }
  return db.transaction(() => {
    db.prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?').run(cifrarClave(clave), u.id)
    return crearCodigoRecuperacion(db)
  })()
}
