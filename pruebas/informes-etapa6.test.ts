// Etapa 6: informes con detalle (compras por proveedor, utilidad por producto/combo y venta, bajo el mínimo, IVA) y Excel del mes.
import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import ExcelJS from 'exceljs'
import { baseDePrueba } from './base-de-prueba'
import { calcularInforme, tablasDelMes } from '../src/main/db/repositorios/informes'
import { confirmarFactura, guardarBorrador } from '../src/main/db/repositorios/facturas'
import { guardarProveedor, listarProveedores } from '../src/main/db/repositorios/compras'
import { guardarProducto } from '../src/main/db/repositorios/productos'
import { guardarPromocion } from '../src/main/db/repositorios/catalogo'
import { anularVenta, cobrarVenta } from '../src/main/db/repositorios/ventas'
import { guardarConfiguracion } from '../src/main/db/repositorios/configuracion'
import { idTipo } from '../src/main/db/repositorios/inventario'
import { ivaIncluido } from '../src/compartido/reglas/costos'
import { libroMesDatos } from '../src/main/excel'
import type { DatosFactura, DatosProducto, TablaInforme } from '../src/compartido/tipos'

let db: Database.Database
let crema: number
let jabon: number
let provA: number
let provB: number
const hoy = new Date()
const fechaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

const producto = (d: Partial<DatosProducto>): DatosProducto => ({
  nombre: 'X', categoriaId: null, codigo: '', codigoBarras: '', precio: 0, costo: 0, existencias: 0, stockMinimo: 0,
  lote: '', vence: '', proveedorId: null, ...d
})
const factura = (d: Partial<DatosFactura>): DatosFactura => ({
  proveedorId: provA, numero: 'F-1', fecha: fechaHoy, flete: 0, otrosCostos: 0, iva: 0, reparto: 'valor', observaciones: '',
  lineas: [{ productoId: crema, cantidad: 10, subtotal: 100000 }], ...d
})
const tabla = (t: TablaInforme[], titulo: string): TablaInforme => {
  const x = t.find((tb) => tb.titulo === titulo)
  if (!x) throw new Error(`No está la tabla ${titulo}`)
  return x
}
const vender = (lineas: { productoId: number; cantidad: number }[]): number =>
  cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: lineas.map((l) => ({ tipo: 'producto' as const, ...l })) }).ventaId

beforeEach(() => {
  db = baseDePrueba()
  // Se parte sin ventas ni compras de ejemplo para que las cuentas sean exactas.
  db.exec('DELETE FROM venta_componentes; DELETE FROM detalle_venta; DELETE FROM ventas; UPDATE ordenes_compra SET estado = \'Pedida\'')
  crema = guardarProducto(db, 1, 1, producto({ nombre: 'Crema informe', precio: 20000, costo: 8000, existencias: 50, stockMinimo: 5 })).id
  jabon = guardarProducto(db, 1, 1, producto({ nombre: 'Jabón informe', precio: 10000, costo: 6000, existencias: 2, stockMinimo: 10 })).id
  provA = listarProveedores(db, 1)[0].id
  provB = guardarProveedor(db, 1, { nombre: 'Proveedor B', contacto: '', telefono: '', diasEntrega: 3 }).id
})

describe('compras por fecha y proveedor', () => {
  it('agrupa las facturas confirmadas por proveedor y las lista por fecha; los borradores no cuentan', () => {
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ numero: 'A-1', flete: 5000, iva: 19000 })).id)
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ numero: 'A-2', lineas: [{ productoId: jabon, cantidad: 5, subtotal: 30000 }] })).id)
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ proveedorId: provB, numero: 'B-1', lineas: [{ productoId: jabon, cantidad: 2, subtotal: 12000 }] })).id)
    guardarBorrador(db, 1, 1, factura({ numero: 'BORRADOR', lineas: [{ productoId: crema, cantidad: 1, subtotal: 999999 }] }))

    const inf = calcularInforme(db, 1, 'compras', 'mes')
    expect(inf.total).toBe(124000 + 30000 + 12000)
    const porProv = tabla(inf.tablas, 'Compras por proveedor')
    const nombreA = listarProveedores(db, 1).find((p) => p.id === provA)!.nombre
    expect(porProv.filas[0]).toEqual([nombreA, 2, 130000, 5000, 19000, 154000])
    expect(porProv.filas[1]).toEqual(['Proveedor B', 1, 12000, 0, 0, 12000])
    expect(porProv.total).toEqual(['Total', 3, 142000, 5000, 19000, 166000])
    expect(tabla(inf.tablas, 'Compras por fecha').filas.map((f) => f[2])).toEqual(['A-1', 'A-2', 'B-1'])
  })
})

describe('utilidad por venta, producto y combo', () => {
  it('suma lo vendido, el costo del momento y el margen; las anuladas no cuentan', () => {
    vender([{ productoId: crema, cantidad: 2 }, { productoId: jabon, cantidad: 1 }])
    vender([{ productoId: crema, cantidad: 1 }])
    anularVenta(db, 1, 1, vender([{ productoId: jabon, cantidad: 1 }]))
    // Cambiar el costo después no cambia la utilidad de lo ya vendido.
    guardarProducto(db, 1, 1, producto({ id: crema, nombre: 'Crema informe', precio: 20000, costo: 15000, existencias: 47, stockMinimo: 5 }))

    const inf = calcularInforme(db, 1, 'utilidad', 'mes')
    const porArticulo = tabla(inf.tablas, 'Utilidad por producto o combo')
    expect(porArticulo.filas).toEqual([
      ['Crema informe', 'Producto', 3, 60000, 24000, 36000, 60],
      ['Jabón informe', 'Producto', 1, 10000, 6000, 4000, 40]
    ])
    expect(porArticulo.total).toEqual(['Total', null, 4, 70000, 30000, 40000, 57.1])
    const porVenta = tabla(inf.tablas, 'Utilidad por venta')
    expect(porVenta.filas.map((f) => [f[3], f[5]])).toEqual([[20000, 12000], [50000, 28000]])
    expect(inf.total).toBe(40000)
  })

  it('un combo aparece con su nombre y su costo completo', () => {
    const combo = guardarPromocion(db, 1, {
      tipo: 'Combo', nombre: 'Kit baño', incluye: '', precio: 25000,
      items: [{ tipo: 'producto', productoId: crema, cantidad: 1 }, { tipo: 'producto', productoId: jabon, cantidad: 1 }]
    }).id
    cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'combo', promocionId: combo, cantidad: 1, fragancias: [] }] })
    const fila = tabla(calcularInforme(db, 1, 'utilidad', 'mes').tablas, 'Utilidad por producto o combo').filas[0]
    expect(fila).toEqual(['Kit baño', 'Combo o promoción', 1, 25000, 14000, 11000, 44])
  })
})

describe('bajo el mínimo', () => {
  it('lista lo que está por debajo del mínimo con lo que falta y su costo, incluidos los insumos', () => {
    const esencia = guardarProducto(db, 1, 1, producto({ nombre: 'Esencia vainilla', tipoId: idTipo(db, 1, 'esencia'), costo: 300, existencias: 100, stockMinimo: 500 })).id
    const inf = calcularInforme(db, 1, 'bajoMinimo', 'mes')
    const t = tabla(inf.tablas, 'Productos bajo el mínimo')
    const jab = t.filas.find((f) => f[0] === 'Jabón informe')!
    expect(jab.slice(2)).toEqual([2, 10, 8, 'und', 6000, 48000])
    const ese = t.filas.find((f) => f[0] === 'Esencia vainilla')!
    expect(ese.slice(2)).toEqual([100, 500, 400, 'ml', 300, 120000])
    expect(t.filas.some((f) => f[0] === 'Crema informe')).toBe(false)
    expect(esencia).toBeGreaterThan(0)
    expect(inf.total).toBe(t.total![7])
  })
})

describe('IVA en compras y ventas', () => {
  it('saca el IVA incluido en las ventas y separa el de compras descontable del que va al costo', () => {
    expect(ivaIncluido(119000, 19)).toBe(19000)
    expect(ivaIncluido(50000, 0)).toBe(0)
    guardarConfiguracion(db, 1, 'iva_ventas', '19')
    vender([{ productoId: crema, cantidad: 5 }, { productoId: jabon, cantidad: 1 }]) // 110.000 con IVA incluido
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ numero: 'I-1', iva: 19000 })).id)
    guardarConfiguracion(db, 1, 'iva_compras_no_descontable', '1')
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ numero: 'I-2', iva: 5700, lineas: [{ productoId: jabon, cantidad: 5, subtotal: 30000 }] })).id)

    const inf = calcularInforme(db, 1, 'iva', 'mes')
    const resumen = tabla(inf.tablas, 'Resumen de IVA')
    expect(resumen.filas.map((f) => f[1])).toEqual([110000, 17563, 19000, 5700])
    expect(inf.total).toBe(17563 - 19000)
    expect(tabla(inf.tablas, 'Facturas de compra con IVA').filas.map((f) => f[5])).toEqual(['Descontable', 'Sumado al costo'])
  })

  it('el porcentaje de IVA de las ventas se valida', () => {
    expect(() => guardarConfiguracion(db, 1, 'iva_ventas', 'diecinueve')).toThrow(/porcentaje/)
    expect(() => guardarConfiguracion(db, 1, 'iva_ventas', '150')).toThrow(/porcentaje/)
    guardarConfiguracion(db, 1, 'iva_ventas', '5.5')
  })
})

describe('Excel del mes', () => {
  it('trae las hojas Ventas, Compras, Inventario y Utilidad con sus totales', async () => {
    vender([{ productoId: crema, cantidad: 2 }])
    confirmarFactura(db, 1, 1, guardarBorrador(db, 1, 1, factura({ numero: 'M-1' })).id)
    const tablas = tablasDelMes(db, 1, hoy.getFullYear(), hoy.getMonth() + 1)
    expect(tablas.map((t) => t.titulo)).toEqual(['Ventas', 'Compras', 'Inventario', 'Utilidad'])
    expect(tabla(tablas, 'Ventas').total!.slice(-3)).toEqual([40000, 16000, 24000])
    expect(tabla(tablas, 'Compras').filas.map((f) => f[2])).toEqual(['M-1'])
    expect(tabla(tablas, 'Inventario').filas.some((f) => f[0] === 'Crema informe')).toBe(true)

    const datos = await libroMesDatos(tablas, { nombre: 'Prueba', nit: '', direccion: '', telefono: '', logo: null, mensajeRecibo: '' } as never, hoy.getFullYear(), hoy.getMonth() + 1)
    const libro = new ExcelJS.Workbook()
    await libro.xlsx.load(datos as unknown as ArrayBuffer)
    expect(libro.worksheets.map((h) => h.name)).toEqual(['Ventas', 'Compras', 'Inventario', 'Utilidad'])
  })

  it('un mes sin movimiento sale vacío, no con datos de otro mes', () => {
    vender([{ productoId: crema, cantidad: 1 }])
    const t = tablasDelMes(db, 1, 2001, 1)
    expect(tabla(t, 'Ventas').filas).toEqual([])
    expect(tabla(t, 'Compras').filas).toEqual([])
  })
})
