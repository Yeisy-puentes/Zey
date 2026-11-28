import { describe, expect, it } from 'vitest'
import {
  costoFragancia, mlAlcohol, mlEsencia, precioFragancia, sugerirPrecioPorcentaje, sugerirPrecioTamano, validarPreparacion
} from '@compartido/reglas/fragancias'

describe('fragancias preparadas', () => {
  it('precio = tabla[tamaño][porcentaje] + lo que suma el frasco', () => {
    expect(precioFragancia(42000, 15000)).toBe(57000)
    expect(precioFragancia(80000, 0)).toBe(80000)
  })

  it('esencia usada = tamaño × porcentaje (100 ml al 80 % = 80 ml)', () => {
    expect(mlEsencia(100, 80)).toBe(80)
    expect(mlEsencia(50, 30)).toBe(15)
    expect(mlEsencia(30, 25)).toBe(8) // 7,5 se redondea
  })

  it('alcohol y fijador = tamaño − esencia', () => {
    expect(mlAlcohol(100, 30)).toBe(70)
    expect(mlAlcohol(30, 25)).toBe(22)
  })

  it('costo aproximado como en el simulador "Así queda"', () => {
    // 50 ml al 30 %: 15 ml × 380 + 35 ml × 40 + frasco 9.000
    expect(costoFragancia(50, 30, 380, 40, 9000)).toBe(15 * 380 + 35 * 40 + 9000)
  })

  it('sugerencias de precio redondeadas a mil', () => {
    // Último porcentaje 40 % a $ 80.000, nuevo 80 % → 80.000 × (0,6 + 0,4 × 2) = 112.000
    expect(sugerirPrecioPorcentaje(80000, 80, 40)).toBe(112000)
    // Tamaño nuevo 15 ml con precio de 100 ml en $ 68.000 → 68.000 × (0,35 + 0,0975) = 30.430 → 30.000
    expect(sugerirPrecioTamano(68000, 15)).toBe(30000)
    expect(sugerirPrecioTamano(1000, 1)).toBe(1000) // nunca menos de mil
  })
})

describe('validación antes de agregar a la bandeja', () => {
  const base = { mlEnBodega: 140, mlReservados: 0, mlNecesarios: 30, frascosEnBodega: 2, frascosReservados: 0 }

  it('deja agregar si alcanza la esencia y hay frasco', () => {
    const r = validarPreparacion(base)
    expect(r.ok).toBe(true)
    expect(r.mlRestantes).toBe(110)
  })

  it('cuenta lo que ya está reservado en la bandeja', () => {
    const r = validarPreparacion({ ...base, mlReservados: 120 })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.motivo).toBe('esencia')
      expect(r.mensaje).toBe('No alcanza la esencia: quedan 20 ml')
    }
  })

  it('no deja agregar si no quedan frascos de ese tipo', () => {
    const r = validarPreparacion({ ...base, frascosReservados: 2 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.motivo).toBe('frasco')
  })

  it('justo lo necesario sí alcanza', () => {
    expect(validarPreparacion({ ...base, mlEnBodega: 30, frascosEnBodega: 1 }).ok).toBe(true)
  })
})
