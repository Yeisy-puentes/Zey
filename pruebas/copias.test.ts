import { describe, expect, it } from 'vitest'
import { carpetasMes, copiasVencidas, cuandoCopia, mesesPorActualizar, nombreCopia, nombreExcelMes, tamanoTexto, tocaCopia, tocaInformeLunes } from '@compartido/reglas/copias'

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

describe('retención: 30 diarias y una por mes', () => {
  const dia = (d: number, h = 12, extra: Partial<{ tipo: string }> = {}): { id: string; fecha: Date; tipo?: string } =>
    ({ id: `${d}-${h}${extra.tipo ?? ''}`, fecha: new Date(2026, 10, d, h), ...extra })
  it('de varias copias el mismo día queda solo la última', () => {
    const copias = [dia(28, 9), dia(28, 12), dia(28, 15)]
    expect(copiasVencidas(copias, '30', ahora).map((c) => c.id)).toEqual(['28-9', '28-12'])
  })
  it('dentro de los 30 días queda una por día', () => {
    const copias = [dia(1), dia(2), dia(15), dia(27)] // 1 nov es el día 28 hacia atrás: dentro de los 30
    expect(copiasVencidas(copias, '30', ahora)).toEqual([])
  })
  it('antes de los 30 días queda la más reciente de cada mes', () => {
    const copias = [
      { id: 'oct-5', fecha: new Date(2026, 9, 5) }, { id: 'oct-20', fecha: new Date(2026, 9, 20) }, { id: 'oct-28', fecha: new Date(2026, 9, 28) },
      { id: 'ago-3', fecha: new Date(2026, 7, 3) }, { id: 'ago-30', fecha: new Date(2026, 7, 30) },
      { id: 'nov-20', fecha: new Date(2026, 10, 20) }
    ]
    // El 30 de octubre es el primer día de la ventana de 30 días; 28 oct ya es "mensual".
    expect(copiasVencidas(copias, '30', ahora).map((c) => c.id).sort()).toEqual(['ago-3', 'oct-20', 'oct-5'])
  })
  it('cada tipo de copia se cuenta aparte', () => {
    const copias = [dia(28, 9), dia(28, 10, { tipo: 'informe' })]
    expect(copiasVencidas(copias, '30', ahora)).toEqual([])
  })
  it('90 días deja una por día en una ventana más larga', () => {
    const copias = [{ id: 'sep-1', fecha: new Date(2026, 8, 1) }, { id: 'sep-2', fecha: new Date(2026, 8, 2) }]
    expect(copiasVencidas(copias, '90', ahora)).toEqual([])
    expect(copiasVencidas(copias, '30', ahora).map((c) => c.id)).toEqual(['sep-1'])
  })
  it('"siempre" no borra nada', () => expect(copiasVencidas([dia(28, 9), dia(28, 10)], 'siempre', ahora)).toEqual([]))
})

describe('Excel del mes', () => {
  it('un nombre fijo por mes', () => expect(nombreExcelMes(2026, 3)).toBe('Zey_2026-03.xlsx'))
  it('carpetas Año / Mes', () => expect(carpetasMes(2026, 12)).toEqual(['2026', '12 Diciembre']))
  it('se actualiza una vez al día', () => {
    expect(mesesPorActualizar(null, ahora)).toEqual([{ ano: 2026, mes: 11 }])
    expect(mesesPorActualizar('2026-11-28', ahora)).toEqual([])
    expect(mesesPorActualizar('2026-11-27', ahora)).toEqual([{ ano: 2026, mes: 11 }])
  })
  it('al cambiar de mes también cierra el mes anterior', () => {
    expect(mesesPorActualizar('2026-10-31', ahora)).toEqual([{ ano: 2026, mes: 10 }, { ano: 2026, mes: 11 }])
  })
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
