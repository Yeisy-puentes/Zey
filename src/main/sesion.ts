// Sesión activa: vive en el proceso principal (la interfaz no puede inventarla ni cambiar sus permisos).
import type { Sesion } from '@compartido/tipos'

let actual: Sesion | null = null

export const obtenerSesion = (): Sesion | null => actual
export const fijarSesion = (s: Sesion | null): void => { actual = s }

/** Devuelve la sesión o lanza un error si no hay nadie dentro. */
export function exigirSesion(): Sesion {
  if (!actual) throw new Error('Tu sesión terminó. Vuelve a entrar.')
  return actual
}
