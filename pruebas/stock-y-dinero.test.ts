import { describe, expect, it } from 'vitest'
import { aplicarMovimiento, anchoBarra, estadoStock, filtroDeEstado } from '@compartido/reglas/stock'
import { formatoPesos, leerEntero, redondearMil } from '@compartido/reglas/dinero'

describe('estado del stock', () => {
  it('agotado con 0 existencias', () => expect(estadoStock(0, 30)).toBe('agotado'))
  it('crítico por debajo del 25 %', () => expect(estadoStock(5, 30)).toBe('critico'))
  it('bajo entre 25 % y 49 %', () => {
    expect(estadoStock(4, 15)).toBe('bajo')
    expect(estadoStock(7, 18)).toBe('bajo')
  })
  it('disponible desde el 50 %', () => expect(estadoStock(15, 30)).toBe('disponible'))
  it('sin mínimo definido cuenta como disponible', () => expect(estadoStock(3, 0)).toBe('disponible'))
  it('el filtro "Stock bajo" agrupa crítico y bajo', () => {
    expect(filtroDeEstado('critico')).toBe('Stock bajo')
    expect(filtroDeEstado('bajo')).toBe('Stock bajo')
    expect(filtroDeEstado('agotado')).toBe('Agotados')
  })
  it('la barra nunca pasa del 100 % y se ve aunque sea poco', () => {
    expect(anchoBarra(60, 30)).toBe(100)
    expect(anchoBarra(1, 200)).toBe(2)
    expect(anchoBarra(0, 30)).toBe(0)
  })
})

describe('movimientos de inventario', () => {
  it('entrada y devolución suman', () => {
    expect(aplicarMovimiento(10, 'entrada', 5)).toBe(15)
    expect(aplicarMovimiento(10, 'devolucion', 1)).toBe(11)
  })
  it('salida resta y no deja quedar en negativo', () => {
    expect(aplicarMovimiento(10, 'salida', 4)).toBe(6)
    expect(aplicarMovimiento(3, 'salida', 4)).toBeNull()
  })
  it('ajuste fija la existencia contada', () => expect(aplicarMovimiento(10, 'ajuste', 8)).toBe(8))
  it('rechaza cantidades no válidas', () => {
    expect(aplicarMovimiento(10, 'entrada', 0)).toBeNull()
    expect(aplicarMovimiento(10, 'entrada', -2)).toBeNull()
    expect(aplicarMovimiento(10, 'entrada', 1.5)).toBeNull()
  })
})

describe('dinero en pesos enteros', () => {
  it('formatea con puntos de mil', () => {
    expect(formatoPesos(189000)).toBe('$ 189.000')
    expect(formatoPesos(2465000)).toBe('$ 2.465.000')
    expect(formatoPesos(0)).toBe('$ 0')
  })
  it('lee lo que escribe la persona', () => {
    expect(leerEntero('$ 45.000')).toBe(45000)
    expect(leerEntero('')).toBe(0)
  })
  it('redondea a mil', () => expect(redondearMil(30430)).toBe(30000))
})
