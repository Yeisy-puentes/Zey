import { describe, expect, it } from 'vitest'
import {
  PARAMETROS_INICIALES as PAR, auxilio, clavePeriodo, comision, deducciones, liquidar, nombrePeriodo, periodoCorto, rangoNomina, salarioPeriodo
} from '@compartido/reglas/nomina'

describe('nómina', () => {
  it('salario del período: quincena = mitad, mes = completo', () => {
    expect(salarioPeriodo(1_600_000, 'q1')).toBe(800_000)
    expect(salarioPeriodo(1_600_000, 'mes')).toBe(1_600_000)
  })
  it('comisión = ventas del período × porcentaje', () => {
    expect(comision(9_250_000, 3)).toBe(277_500)
    expect(comision(5_000_000, 0)).toBe(0)
  })
  it('salud 4 % + pensión 4 % sobre el salario del período', () => {
    expect(deducciones(800_000, PAR)).toBe(64_000)
    expect(deducciones(800_000, { ...PAR, saludPct: 4, pensionPct: 4.5 })).toBe(68_000)
  })
  it('auxilio de transporte configurable, por período y con tope', () => {
    const par = { ...PAR, auxilioMensual: 200_000, topeAuxilio: 3_000_000 }
    expect(auxilio(1_600_000, 'q1', par)).toBe(100_000)
    expect(auxilio(1_600_000, 'mes', par)).toBe(200_000)
    expect(auxilio(3_500_000, 'mes', par)).toBe(0) // gana más que el tope
    expect(auxilio(1_600_000, 'mes', PAR)).toBe(0) // sin auxilio configurado
  })
  it('neto = salario + auxilio + comisión − deducciones', () => {
    const l = liquidar(1_600_000, 3, 9_250_000, 'q2', PAR)
    expect(l).toEqual({ salario: 800_000, auxilio: 0, comision: 277_500, deducciones: 64_000, neto: 800_000 + 277_500 - 64_000 })
  })
})

describe('períodos de nómina', () => {
  it('1ª quincena: días 1 a 15; 2ª: del 16 a fin de mes', () => {
    const q1 = rangoNomina(2026, 11, 'q1')
    expect([q1.inicio.getDate(), q1.fin.getDate()]).toEqual([1, 16])
    const q2 = rangoNomina(2026, 2, 'q2')
    expect([q2.inicio.getDate(), q2.fin.getMonth(), q2.fin.getDate()]).toEqual([16, 2, 1]) // hasta el 1 de marzo
  })
  it('clave y textos del período', () => {
    expect(clavePeriodo(2026, 11, 'q1')).toBe('2026-11-q1')
    expect(nombrePeriodo(2026, 11, 'q2')).toBe('2ª quincena de noviembre 2026')
    expect(periodoCorto('2026-11-q1')).toBe('1ª quincena nov')
    expect(periodoCorto('2026-11-mes')).toBe('Mes de nov')
  })
})
