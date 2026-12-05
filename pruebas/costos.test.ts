import { describe, expect, it } from 'vitest'
import {
  consumoCombo, costoUnitarioReal, faltantes, precioSugerido, promedioPonderado, repartirMonto, revertirPromedio, utilidad
} from '../src/compartido/reglas/costos'

describe('reparto del flete', () => {
  it('reparte proporcional al valor y la suma cuadra exacta', () => {
    const partes = repartirMonto([{ valor: 600000, cantidad: 1000 }, { valor: 300000, cantidad: 50 }, { valor: 100000, cantidad: 10 }], 20000)
    expect(partes).toEqual([12000, 6000, 2000])
  })

  it('reparte por cantidad si se elige esa opción', () => {
    expect(repartirMonto([{ valor: 900, cantidad: 30 }, { valor: 100, cantidad: 10 }], 4000, 'cantidad')).toEqual([3000, 1000])
  })

  it('no pierde ni inventa pesos al redondear', () => {
    const partes = repartirMonto([{ valor: 1, cantidad: 1 }, { valor: 1, cantidad: 1 }, { valor: 1, cantidad: 1 }], 10000)
    expect(partes.reduce((a, b) => a + b, 0)).toBe(10000)
    expect(Math.max(...partes) - Math.min(...partes)).toBeLessThanOrEqual(1)
  })

  it('sin flete no reparte nada; con bases en cero reparte por partes iguales', () => {
    expect(repartirMonto([{ valor: 5, cantidad: 1 }], 0)).toEqual([0])
    expect(repartirMonto([{ valor: 0, cantidad: 0 }, { valor: 0, cantidad: 0 }], 100)).toEqual([50, 50])
  })
})

describe('costo unitario real', () => {
  it('suma la parte del flete y divide por la cantidad', () => {
    // 1000 ml de esencia a 300.000 + 12.000 de flete → 312 por ml
    expect(costoUnitarioReal({ subtotal: 300000, cantidad: 1000, parteCostos: 12000, iva: 57000 })).toBe(312)
  })

  it('el IVA no infla el costo, salvo que no sea descontable', () => {
    const base = { subtotal: 100000, cantidad: 10, parteCostos: 0, iva: 19000 }
    expect(costoUnitarioReal(base)).toBe(10000)
    expect(costoUnitarioReal({ ...base, ivaNoDescontable: true })).toBe(11900)
  })

  it('no acepta cantidad cero', () => {
    expect(() => costoUnitarioReal({ subtotal: 1, cantidad: 0, parteCostos: 0 })).toThrow()
  })
})

describe('promedio ponderado', () => {
  it('(stock anterior × costo anterior + cantidad × costo nuevo) / stock total', () => {
    // 200 ml a 300 + 1000 ml a 360 → 350
    expect(promedioPonderado(200, 300, 1000, 360)).toBe(350)
  })

  it('sin stock anterior, el costo es el de la compra', () => {
    expect(promedioPonderado(0, 999, 10, 4500)).toBe(4500)
    expect(promedioPonderado(-3, 999, 10, 4500)).toBe(4500)
  })

  it('anular la compra devuelve el costo anterior', () => {
    const nuevo = promedioPonderado(200, 300, 1000, 360)
    expect(revertirPromedio(1200, nuevo, 1000, 360)).toBe(300)
  })

  it('si ya no queda stock al anular, conserva el costo actual', () => {
    expect(revertirPromedio(10, 500, 10, 500)).toBe(500)
  })
})

describe('precio sugerido', () => {
  it('costo × (1 + margen), redondeado a la centena hacia arriba', () => {
    expect(precioSugerido(10000, 60)).toBe(16000)
    expect(precioSugerido(3125, 50)).toBe(4700) // 4687,5 → 4700
    expect(precioSugerido(3125, 50, 1)).toBe(4688)
  })

  it('sin costo no sugiere precio', () => {
    expect(precioSugerido(0, 80)).toBe(0)
  })

  it('utilidad y margen real', () => {
    expect(utilidad(16000, 10000)).toEqual({ utilidad: 6000, margenPct: 37.5 })
  })
})

describe('descuento de ml y frascos en combos', () => {
  const crema = { tipo: 'producto' as const, productoId: 1, cantidad: 1, costo: 8000 }
  const fragancia = { tipo: 'fragancia' as const, esenciaProductoId: 10, frascoProductoId: 20, tamanoMl: 100, porcentaje: 30, costoMl: 350, costoFrasco: 3000, costoMlAlcohol: 40 }

  it('descuenta la crema, los ml de esencia según el porcentaje y un frasco', () => {
    const { consumo, costo } = consumoCombo([crema, fragancia])
    expect(Object.fromEntries(consumo)).toEqual({ 1: 1, 10: 30, 20: 1 })
    // 8000 + (30 × 350 + 70 × 40 + 3000) = 8000 + 16300
    expect(costo).toBe(24300)
  })

  it('acepta ml directos y multiplica por la cantidad de combos', () => {
    const { consumo } = consumoCombo([crema, { ...fragancia, porcentaje: undefined, ml: 25 }], 2)
    expect(Object.fromEntries(consumo)).toEqual({ 1: 2, 10: 50, 20: 2 })
  })

  it('suma la misma esencia y el mismo frasco si se repiten en el combo', () => {
    const { consumo } = consumoCombo([fragancia, { ...fragancia, tamanoMl: 50, porcentaje: 20 }])
    expect(consumo.get(10)).toBe(40) // 30 + 10
    expect(consumo.get(20)).toBe(2)
  })

  it('no deja una fragancia sin porcentaje ni ml, ni más esencia que el frasco', () => {
    expect(() => consumoCombo([{ ...fragancia, porcentaje: undefined }])).toThrow()
    expect(() => consumoCombo([{ ...fragancia, porcentaje: undefined, ml: 120 }])).toThrow()
  })

  it('avisa qué no alcanza', () => {
    const { consumo } = consumoCombo([crema, fragancia])
    expect(faltantes(consumo, new Map([[1, 5], [10, 20], [20, 3]]))).toEqual([{ productoId: 10, necesita: 30, hay: 20 }])
  })
})
