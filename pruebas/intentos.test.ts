// Límite de intentos de inicio de sesión.
import { describe, expect, it } from 'vitest'
import { INTENTOS_LIBRES, LimiteDeIntentos } from '../src/main/intentos'

function nuevo(): { l: LimiteDeIntentos; avanzar: (ms: number) => void } {
  let t = 1_000_000
  return { l: new LimiteDeIntentos(() => t), avanzar: (ms) => { t += ms } }
}

describe('límite de intentos', () => {
  it('deja equivocarse unas veces sin esperar', () => {
    const { l } = nuevo()
    for (let i = 0; i < INTENTOS_LIBRES - 1; i++) l.fallo(1, 'ana')
    expect(() => l.revisar(1, 'ana')).not.toThrow()
  })
  it('bloquea tras varios errores y la espera crece', () => {
    const { l, avanzar } = nuevo()
    for (let i = 0; i < INTENTOS_LIBRES; i++) l.fallo(1, 'Ana ')
    expect(() => l.revisar(1, 'ana')).toThrow(/30 segundos/)
    avanzar(30_000)
    expect(() => l.revisar(1, 'ana')).not.toThrow()
    l.fallo(1, 'ana')
    expect(() => l.revisar(1, 'ana')).toThrow(/1 minutos|60 segundos/)
  })
  it('solo afecta a ese usuario en esa empresa, y entrar bien lo borra', () => {
    const { l } = nuevo()
    for (let i = 0; i < INTENTOS_LIBRES; i++) l.fallo(1, 'ana')
    expect(() => l.revisar(1, 'luis')).not.toThrow()
    expect(() => l.revisar(2, 'ana')).not.toThrow()
    l.exito(1, 'ana')
    expect(() => l.revisar(1, 'ana')).not.toThrow()
  })
  it('la espera no pasa de 15 minutos', () => {
    const { l } = nuevo()
    for (let i = 0; i < 40; i++) l.fallo(1, 'ana')
    expect(() => l.revisar(1, 'ana')).toThrow(/15 minutos/)
  })
})
