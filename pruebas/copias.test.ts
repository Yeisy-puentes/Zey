import { describe, expect, it } from 'vitest'
import { copiasVencidas, cuandoCopia, nombreCopia, tamanoTexto, tocaCopia, tocaInformeLunes } from '@compartido/reglas/copias'

const ahora = new Date(2026, 10, 28, 15, 40) // sábado 28 nov 2026, 3:40 p. m.
const haceHoras = (h: number): Date => new Date(ahora.getTime() - h * 3600000)

describe('cuándo toca una copia automática', () => {
  it('cada hora', () => {
    expect(tocaCopia('hora', haceHoras(0.5), ahora)).toBe(false)
    expect(tocaCopia('hora', haceHoras(1), ahora)).toBe(true)
  })
  it('una vez al día', () => {
    expect(tocaCopia('diaria', haceHoras(23), ahora)).toBe(false)
    expect(tocaCopia('diaria', haceHoras(24), ahora)).toBe(true)
  })
  it('si nunca se ha hecho una copia, toca de una vez', () => expect(tocaCopia('diaria', null, ahora)).toBe(true))
  it('"al cerrar Zey" solo se hace al salir', () => {
    expect(tocaCopia('cierre', haceHoras(48), ahora)).toBe(false)
    expect(tocaCopia('cierre', haceHoras(0), ahora, true)).toBe(true)
    expect(tocaCopia('hora', haceHoras(5), ahora, true)).toBe(false)
  })
})

describe('retención', () => {
  const copias = [{ id: 1, fecha: haceHoras(24 * 10) }, { id: 2, fecha: haceHoras(24 * 40) }, { id: 3, fecha: haceHoras(24 * 100) }]
  it('30 días borra las de más de 30', () => expect(copiasVencidas(copias, '30', ahora).map((c) => c.id)).toEqual([2, 3]))
  it('90 días borra las de más de 90', () => expect(copiasVencidas(copias, '90', ahora).map((c) => c.id)).toEqual([3]))
  it('"siempre" no borra nada', () => expect(copiasVencidas(copias, 'siempre', ahora)).toEqual([]))
})

describe('textos de las copias', () => {
  it('nombre del archivo con fecha y hora local', () => expect(nombreCopia(ahora)).toBe('zey-2026-11-28-1540.sqlite.gz'))
  it('cuándo se hizo', () => {
    expect(cuandoCopia(haceHoras(2), ahora)).toMatch(/^Hoy, /)
    expect(cuandoCopia(haceHoras(24), ahora)).toMatch(/^Ayer, /)
  })
  it('tamaño legible', () => {
    expect(tamanoTexto(4_812_000)).toBe('4,6 MB')
    expect(tamanoTexto(2048)).toBe('2 KB')
  })
  it('el informe del lunes se envía una sola vez ese día', () => {
    const lunes = new Date(2026, 10, 30, 9, 0)
    expect(tocaInformeLunes(lunes, null)).toBe(true)
    expect(tocaInformeLunes(lunes, '2026-11-30')).toBe(false)
    expect(tocaInformeLunes(ahora, null)).toBe(false)
  })
})
