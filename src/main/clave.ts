// Contraseñas: se guardan con scrypt (incluido en Node) y una sal aleatoria. Nunca en texto plano.
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'

const LARGO = 64

export const CLAVE_MINIMA = 6

export function cifrarClave(clave: string): string {
  if (clave.length < CLAVE_MINIMA) throw new Error(`La contraseña debe tener al menos ${CLAVE_MINIMA} caracteres.`)
  const sal = randomBytes(16)
  const hash = scryptSync(clave, sal, LARGO)
  return `scrypt$${sal.toString('hex')}$${hash.toString('hex')}`
}

export function verificarClave(clave: string, guardada: string): boolean {
  const [tipo, salHex, hashHex] = guardada.split('$')
  if (tipo !== 'scrypt' || !salHex || !hashHex) return false
  const esperado = Buffer.from(hashHex, 'hex')
  const calculado = scryptSync(clave, Buffer.from(salHex, 'hex'), esperado.length)
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado)
}

/** Un usuario tiene contraseña utilizable si su hash es de scrypt (el '!' inicial no lo es). */
export const tieneClave = (guardada: string): boolean => guardada.startsWith('scrypt$')
