// Lo necesario para usar Zey en un negocio real: empezar desde cero, quitar productos y anular ventas (con la base real).
import { describe, expect, it } from 'vitest'
import { baseDePrueba } from './base-de-prueba'
import { completarAsistente } from '../src/main/db/repositorios/autenticacion'
import { listarCategorias, listarProductos, quitarProducto } from '../src/main/db/repositorios/productos'
import { obtenerFragancias } from '../src/main/db/repositorios/fragancias'
import { anularVenta, cobrarVenta, obtenerVenta, ventasDeHoy } from '../src/main/db/repositorios/ventas'
import { calcularInforme } from '../src/main/db/repositorios/informes'
import { listarProveedores } from '../src/main/db/repositorios/compras'

function instalar(ejemplo: boolean): ReturnType<typeof baseDePrueba> {
  const db = baseDePrueba()
  completarAsistente(db, {
    empresa: 'Mi negocio', tipo: 'Perfumería', categorias: listarCategorias(db, 1),
    nombre: 'Dueña', usuario: 'duena', clave: 'clave123', tema: 'morado', ejemplo
  })
  return db
}

describe('primer uso', () => {
  it('"Desde cero" deja la empresa sin productos, fragancias ni proveedores de ejemplo', () => {
    const db = instalar(false)
    expect(listarProductos(db, 1)).toHaveLength(0)
    expect(obtenerFragancias(db, 1).esencias).toHaveLength(0)
    expect(obtenerFragancias(db, 1).frascos).toHaveLength(0)
    expect(listarProveedores(db, 1)).toHaveLength(0)
    expect(listarCategorias(db, 1).length).toBeGreaterThan(0) // las categorías elegidas se conservan
  })
  it('"Con datos de ejemplo" conserva el catálogo de la perfumería', () => {
    expect(listarProductos(instalar(true), 1).length).toBeGreaterThan(10)
  })
})

describe('quitar producto', () => {
  it('sale del catálogo pero sus ventas siguen en los informes', () => {
    const db = instalar(true)
    const p = listarProductos(db, 1).find((x) => x.existencias > 0)!
    cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] })
    quitarProducto(db, 1, p.id)
    expect(listarProductos(db, 1).some((x) => x.id === p.id)).toBe(false)
    expect(calcularInforme(db, 1, 'ventas', 'hoy').total).toBe(p.precio)
    expect(() => cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] })).toThrow(/ya no existe/)
  })
})

describe('anular venta', () => {
  it('devuelve productos, ml de esencia y frascos, y la venta deja de contar', () => {
    const db = instalar(true)
    const p = listarProductos(db, 1).find((x) => x.existencias >= 2)!
    const f = obtenerFragancias(db, 1)
    const e = f.esencias[0], frasco = f.frascos[0]
    const r = cobrarVenta(db, 1, 1, {
      medioPago: 'Nequi',
      lineas: [
        { tipo: 'producto', productoId: p.id, cantidad: 2 },
        { tipo: 'fragancia', esenciaId: e.id, porcentajeId: f.porcentajes[1].id, tamanoId: f.tamanos[2].id, frascoId: frasco.id, cantidad: 1 }
      ]
    })
    expect(calcularInforme(db, 1, 'ventas', 'hoy').total).toBe(r.total)

    const anulada = anularVenta(db, 1, 1, r.ventaId)
    expect(anulada.anulada).toBe(true)
    expect(listarProductos(db, 1).find((x) => x.id === p.id)!.existencias).toBe(p.existencias)
    const f2 = obtenerFragancias(db, 1)
    expect(f2.esencias.find((x) => x.id === e.id)!.mlEnBodega).toBe(e.mlEnBodega)
    expect(f2.frascos.find((x) => x.id === frasco.id)!.stock).toBe(frasco.stock)
    expect(calcularInforme(db, 1, 'ventas', 'hoy').total).toBe(0)
    expect(() => anularVenta(db, 1, 1, r.ventaId)).toThrow(/ya estaba anulada/)
  })
  it('el recibo trae el detalle de lo vendido', () => {
    const db = instalar(true)
    const p = listarProductos(db, 1).find((x) => x.existencias > 0)!
    const r = cobrarVenta(db, 1, 1, { medioPago: 'Tarjeta', lineas: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] })
    const v = obtenerVenta(db, 1, r.ventaId)
    expect(v.lineas).toEqual([{ descripcion: p.nombre, cantidad: 1, precioUnitario: p.precio }])
    expect(v.vendedor).toBe('Dueña')
    expect(ventasDeHoy(db, 1).map((x) => x.id)).toContain(r.ventaId)
  })
})
