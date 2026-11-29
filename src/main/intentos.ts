// Límite de intentos de inicio de sesión: tras varios errores seguidos con el mismo usuario se espera un rato.
// La espera crece con cada error extra (30 s, 1 min, 2 min… hasta 15 min) y se borra al entrar bien.

export const INTENTOS_LIBRES = 5
const ESPERA_INICIAL = 30_000
const ESPERA_MAXIMA = 15 * 60_000

interface Registro { errores: number; hasta: number }

export class LimiteDeIntentos {
  private registros = new Map<string, Registro>()
  constructor(private ahora: () => number = Date.now) {}

  private clave(empresaId: number, usuario: string): string {
    return `${empresaId}:${usuario.trim().toLowerCase()}`
  }

  /** Lanza un error si ese usuario todavía debe esperar. */
  revisar(empresaId: number, usuario: string): void {
    const r = this.registros.get(this.clave(empresaId, usuario))
    const falta = r ? r.hasta - this.ahora() : 0
    if (falta > 0) {
      const s = Math.ceil(falta / 1000)
      throw new Error(`Demasiados intentos. Espera ${s < 60 ? `${s} segundos` : `${Math.ceil(s / 60)} minutos`} e intenta de nuevo.`)
    }
  }

  fallo(empresaId: number, usuario: string): void {
    const k = this.clave(empresaId, usuario)
    const r = this.registros.get(k) ?? { errores: 0, hasta: 0 }
    r.errores += 1
    if (r.errores >= INTENTOS_LIBRES) {
      const espera = Math.min(ESPERA_INICIAL * 2 ** (r.errores - INTENTOS_LIBRES), ESPERA_MAXIMA)
      r.hasta = this.ahora() + espera
    }
    this.registros.set(k, r)
  }

  exito(empresaId: number, usuario: string): void {
    this.registros.delete(this.clave(empresaId, usuario))
  }
}
