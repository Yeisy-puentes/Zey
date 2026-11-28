import { describe, expect, it } from 'vitest'
import { avanceOrden, cantidadSugerida, costoOrden, enlaceWhatsApp } from '@compartido/reglas/compras'
import { aTextoSqlite, deTextoSqlite, indiceEnPeriodo, rangoPeriodo, variacion } from '@compartido/reglas/periodos'

describe('compras', () => {
  it('cantidad sugerida = mínimo − existencias, solo si es mayor que 0', () => {
    expect(cantidadSugerida(4, 20)).toBe(16)
    expect(cantidadSugerida(0, 30)).toBe(30)
    expect(cantidadSugerida(25, 20)).toBe(0)
  })
  it('costo de la orden = Σ cantidad × costo', () => {
    expect(costoOrden([{ cantidad: 16, costo: 78000 }, { cantidad: 7, costo: 140000 }])).toBe(16 * 78000 + 7 * 140000)
  })
  it('la barra avanza con el estado', () => {
    expect(avanceOrden('Pedida')).toBeLessThan(avanceOrden('En camino'))
    expect(avanceOrden('Recibida')).toBe(100)
  })
  it('WhatsApp: agrega el 57 a celulares de Colombia y sin teléfono no hay enlace', () => {
    expect(enlaceWhatsApp('300 123 4567', 'Hola')).toBe('https://wa.me/573001234567?text=Hola')
    expect(enlaceWhatsApp('+57 300 123 4567', 'Hola')).toBe('https://wa.me/573001234567?text=Hola')
    expect(enlaceWhatsApp('', 'Hola')).toBeNull()
  })
})

describe('períodos de los informes', () => {
  const sabado = new Date(2026, 10, 28, 15, 30) // sábado 28 de noviembre de 2026

  it('Hoy: de 8 a. m. a 7 p. m., comparado con el mismo día de la semana pasada', () => {
    const r = rangoPeriodo('hoy', sabado)
    expect(r.etiquetas).toHaveLength(12)
    expect(r.texto).toBe('Sábado 28 de noviembre')
    expect(r.comparacion).toBe('vs. sábado pasado')
    expect(r.anteriorInicio.getDate()).toBe(21)
  })
  it('Semana: de domingo a sábado', () => {
    const r = rangoPeriodo('semana', sabado)
    expect(r.texto).toBe('22 al 28 de noviembre')
    expect(r.etiquetas[0]).toBe('Dom')
  })
  it('Mes: semanas S1 a S5 y comparación con el mes anterior', () => {
    const r = rangoPeriodo('mes', sabado)
    expect(r.texto).toBe('Noviembre 2026')
    expect(r.etiquetas).toEqual(['S1', 'S2', 'S3', 'S4', 'S5'])
    expect(r.comparacion).toBe('vs. octubre')
    expect(rangoPeriodo('mes', new Date(2026, 1, 10)).etiquetas).toHaveLength(4) // febrero de 28 días
  })
  it('Año: meses de enero a diciembre', () => {
    const r = rangoPeriodo('ano', sabado)
    expect(r.etiquetas).toHaveLength(12)
    expect(r.comparacion).toBe('vs. 2025')
  })
  it('cada fecha cae en su columna; las horas fuera de 8 a 7 van a los extremos', () => {
    expect(indiceEnPeriodo('hoy', new Date(2026, 10, 28, 6, 0), 12)).toBe(0)
    expect(indiceEnPeriodo('hoy', new Date(2026, 10, 28, 14, 10), 12)).toBe(6)
    expect(indiceEnPeriodo('hoy', new Date(2026, 10, 28, 21, 0), 12)).toBe(11)
    expect(indiceEnPeriodo('mes', new Date(2026, 10, 29), 5)).toBe(4)
    expect(indiceEnPeriodo('ano', new Date(2026, 2, 1), 12)).toBe(2)
  })
  it('las fechas de SQLite (UTC) se leen y escriben sin perder la hora', () => {
    const d = new Date(Date.UTC(2026, 10, 28, 19, 14, 5))
    expect(aTextoSqlite(d)).toBe('2026-11-28 19:14:05')
    expect(deTextoSqlite('2026-11-28 19:14:05').getTime()).toBe(d.getTime())
  })
  it('variación porcentual', () => {
    expect(variacion(112, 100)).toBe(12)
    expect(variacion(80, 100)).toBe(-20)
    expect(variacion(50, 0)).toBeNull()
  })
})
