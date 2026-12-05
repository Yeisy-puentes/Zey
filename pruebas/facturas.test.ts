// Etapa 4: facturas de compra enlazadas al inventario.
import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { baseDePrueba } from './base-de-prueba'
import { calcularFactura } from '../src/compartido/reglas/compras'
import {
  anularFactura, borrarBorrador, confirmarFactura, guardarBorrador, listarFacturas, obtenerFactura, vistaPrevia
} from '../src/main/db/repositorios/facturas'
import { avanzarOrden, crearOrden, guardarProveedor, listarProveedores } from '../src/main/db/repositorios/compras'
import { guardarProducto, listarMovimientos, obtenerProducto, registrarMovimiento } from '../src/main/db/repositorios/productos'
import { guardarConfiguracion } from '../src/main/db/repositorios/configuracion'
import { idTipo } from '../src/main/db/repositorios/inventario'
import { calcularInforme } from '../src/main/db/repositorios/informes'
import type { DatosFactura, DatosProducto } from '../src/compartido/tipos'

let db: Database.Database
let proveedor: number
let crema: number
let esencia: number

const producto = (d: Partial<DatosProducto>): DatosProducto => ({
  nombre: 'X', categoriaId: null, codigo: '', codigoBarras: '', precio: 0, costo: 0, existencias: 0, stockMinimo: 0,
  lote: '', vence: '', proveedorId: null, ...d
})

const factura = (d: Partial<DatosFactura> = {}): DatosFactura => ({
  proveedorId: proveedor, numero: 'FV-100', fecha: '2026-12-01', flete: 0, otrosCostos: 0, iva: 0, reparto: 'valor', observaciones: '',
  lineas: [{ productoId: crema, cantidad: 10, subtotal: 100000 }], ...d
})

beforeEach(() => {
  db = baseDePrueba()
  proveedor = listarProveedores(db, 1)[0].id
  // Crema: 20 und a 8.000 · Esencia: 200 ml a 300/ml
  crema = guardarProducto(db, 1, 1, producto({ nombre: 'Crema prueba', precio: 15000, costo: 8000, existencias: 20 })).id
  esencia = guardarProducto(db, 1, 1, producto({ nombre: 'Coco', tipoId: idTipo(db, 1, 'esencia'), costo: 300, existencias: 200 })).id
})

describe('cálculo de la factura', () => {
  it('reparte flete y otros costos por valor, el IVA aparte, y calcula el costo real', () => {
    const c = calcularFactura([{ cantidad: 10, subtotal: 100000 }, { cantidad: 1000, subtotal: 300000 }],
      { flete: 16000, otrosCostos: 4000, iva: 76000, reparto: 'valor', ivaNoDescontable: false })
    expect(c.lineas.map((l) => l.parteCostos)).toEqual([5000, 15000])
    expect(c.lineas.map((l) => l.parteIva)).toEqual([19000, 57000])
    expect(c.lineas.map((l) => l.costoUnitario)).toEqual([10500, 315]) // (100.000 + 5.000) / 10 · (300.000 + 15.000) / 1000
    expect(c.subtotal).toBe(400000)
    expect(c.total).toBe(496000)
  })

  it('por cantidad, y con IVA no descontable el IVA suma al costo', () => {
    const c = calcularFactura([{ cantidad: 30, subtotal: 90000 }, { cantidad: 10, subtotal: 10000 }],
      { flete: 4000, otrosCostos: 0, iva: 19000, reparto: 'cantidad', ivaNoDescontable: true })
    expect(c.lineas.map((l) => l.parteCostos)).toEqual([3000, 1000])
    expect(c.lineas.map((l) => l.costoUnitario)).toEqual([Math.round((90000 + 3000 + 17100) / 30), Math.round((10000 + 1000 + 1900) / 10)])
  })
})

describe('borrador', () => {
  it('se guarda sin tocar el inventario', () => {
    guardarBorrador(db, 1, 1, factura())
    expect(obtenerProducto(db, 1, crema).existencias).toBe(20)
  })

  it('valida cantidades y valores mayores que cero, proveedor y fecha', () => {
    expect(() => guardarBorrador(db, 1, 1, factura({ lineas: [{ productoId: crema, cantidad: 0, subtotal: 100 }] }))).toThrow(/mayor que cero/)
    expect(() => guardarBorrador(db, 1, 1, factura({ lineas: [{ productoId: crema, cantidad: 2, subtotal: 0 }] }))).toThrow(/mayor que cero/)
    expect(() => guardarBorrador(db, 1, 1, factura({ lineas: [] }))).toThrow(/al menos un producto/)
    expect(() => guardarBorrador(db, 1, 1, factura({ proveedorId: 999 }))).toThrow(/proveedor/)
    expect(() => guardarBorrador(db, 1, 1, factura({ fecha: '2999-01-01' }))).toThrow(/futura/)
    expect(() => guardarBorrador(db, 1, 1, factura({ flete: -5 }))).toThrow()
  })

  it('no deja repetir proveedor + número (sin importar mayúsculas ni espacios)', () => {
    guardarBorrador(db, 1, 1, factura())
    expect(() => guardarBorrador(db, 1, 1, factura({ numero: ' fv-100 ' }))).toThrow(/Ya está registrada/)
    const otro = guardarProveedor(db, 1, { nombre: 'Otro', contacto: '', telefono: '', diasEntrega: 0 })
    expect(() => guardarBorrador(db, 1, 1, factura({ proveedorId: otro.id }))).not.toThrow()
  })

  it('un borrador se puede borrar; una confirmada no', () => {
    const b = guardarBorrador(db, 1, 1, factura())
    borrarBorrador(db, 1, b.id)
    expect(listarFacturas(db, 1)).toHaveLength(0)
    const c = guardarBorrador(db, 1, 1, factura())
    confirmarFactura(db, 1, 1, c.id)
    expect(() => borrarBorrador(db, 1, c.id)).toThrow(/anula/)
  })
})

describe('confirmar', () => {
  it('suma el stock una sola vez y actualiza el costo con promedio ponderado', () => {
    // 10 cremas a 100.000 + 5.000 de flete → 10.500 c/u. Promedio: (20 × 8.000 + 10 × 10.500) / 30 = 8.833
    const f = guardarBorrador(db, 1, 1, factura({ flete: 5000 }))
    confirmarFactura(db, 1, 1, f.id)
    const p = obtenerProducto(db, 1, crema)
    expect(p.existencias).toBe(30)
    expect(p.costo).toBe(Math.round((20 * 8000 + 10 * 10500) / 30))
    expect(() => confirmarFactura(db, 1, 1, f.id)).toThrow(/ya fue confirmada/)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(30)
  })

  it('deja la compra en el kárdex con su costo real y quién la registró', () => {
    const f = guardarBorrador(db, 1, 1, factura({ flete: 5000 }))
    confirmarFactura(db, 1, 1, f.id)
    const m = listarMovimientos(db, 1, crema)[0]
    expect([m.tipo, m.cantidad, m.costoUnitario, m.saldo]).toEqual(['compra', 10, 10500, 30])
    expect(m.nota).toContain('FV-100')
    expect(obtenerFactura(db, 1, f.id).confirmadaPor).toBe('Administración')
  })

  it('funciona con ml: 1.000 ml de esencia con flete', () => {
    // 200 ml a 300 + 1.000 ml a (330.000 + 30.000) / 1000 = 360 → (200 × 300 + 1000 × 360) / 1200 = 350
    const f = guardarBorrador(db, 1, 1, factura({ flete: 30000, lineas: [{ productoId: esencia, cantidad: 1000, subtotal: 330000 }] }))
    confirmarFactura(db, 1, 1, f.id)
    const p = obtenerProducto(db, 1, esencia)
    expect([p.existencias, p.costo]).toEqual([1200, 350])
  })

  it('la vista previa muestra el costo nuevo y el precio sugerido; los precios elegidos se aplican', () => {
    const f = guardarBorrador(db, 1, 1, factura({ flete: 5000 }))
    const v = vistaPrevia(db, 1, f.id)
    expect(v.lineas[0].costoNuevo).toBe(8833)
    expect(v.lineas[0].precioSugerido).toBe(13300) // 8.833 × 1,5 = 13.249,5 → centena hacia arriba
    confirmarFactura(db, 1, 1, f.id, [{ productoId: crema, precio: 16000 }])
    expect(obtenerProducto(db, 1, crema).precio).toBe(16000)
  })

  it('no se confirma sin número, y si algo falla no cambia nada (todo o nada)', () => {
    const sin = guardarBorrador(db, 1, 1, factura({ numero: '' }))
    expect(() => confirmarFactura(db, 1, 1, sin.id)).toThrow(/número/)
    const f = guardarBorrador(db, 1, 1, factura({ numero: 'FV-200', lineas: [{ productoId: crema, cantidad: 10, subtotal: 100000 }, { productoId: esencia, cantidad: 500, subtotal: 150000 }] }))
    expect(() => confirmarFactura(db, 1, 1, f.id, [{ productoId: crema, precio: -1 }])).toThrow()
    expect(obtenerProducto(db, 1, crema).existencias).toBe(20)
    expect(obtenerProducto(db, 1, esencia).existencias).toBe(200)
    expect(obtenerFactura(db, 1, f.id).estado).toBe('borrador')
  })

  it('con IVA no descontable en Ajustes, el IVA infla el costo', () => {
    guardarConfiguracion(db, 1, 'iva_compras_no_descontable', '1')
    const f = guardarBorrador(db, 1, 1, factura({ iva: 19000 }))
    confirmarFactura(db, 1, 1, f.id)
    expect(obtenerFactura(db, 1, f.id).lineas[0].costoUnitario).toBe(11900)
    expect(obtenerFactura(db, 1, f.id).ivaNoDescontable).toBe(true)
  })
})

describe('anular', () => {
  it('revierte stock y costo exactos y registra quién la anuló', () => {
    const f = guardarBorrador(db, 1, 1, factura({ flete: 5000 }))
    confirmarFactura(db, 1, 1, f.id)
    const a = anularFactura(db, 1, 1, f.id, 'Factura duplicada')
    const p = obtenerProducto(db, 1, crema)
    expect([p.existencias, p.costo]).toEqual([20, 8000])
    expect([a.estado, a.anuladaPor, a.motivoAnulacion]).toEqual(['anulada', 'Administración', 'Factura duplicada'])
    expect(listarMovimientos(db, 1, crema)[0].tipo).toBe('anulacion_compra')
  })

  it('si hubo ventas después, deshace el promedio', () => {
    const f = guardarBorrador(db, 1, 1, factura())
    confirmarFactura(db, 1, 1, f.id) // 30 und a (20 × 8.000 + 10 × 10.000) / 30 = 8.667
    registrarMovimiento(db, 1, 1, { productoId: crema, tipo: 'salida', cantidad: 5 })
    anularFactura(db, 1, 1, f.id, 'Error')
    const p = obtenerProducto(db, 1, crema)
    expect(p.existencias).toBe(15)
    expect(p.costo).toBe(Math.round((25 * 8667 - 10 * 10000) / 15))
  })

  it('no anula si ya se gastó lo comprado, ni sin motivo, ni dos veces', () => {
    const f = guardarBorrador(db, 1, 1, factura({ lineas: [{ productoId: esencia, cantidad: 100, subtotal: 30000 }] }))
    confirmarFactura(db, 1, 1, f.id)
    expect(() => anularFactura(db, 1, 1, f.id, '')).toThrow(/por qué/)
    registrarMovimiento(db, 1, 1, { productoId: esencia, tipo: 'salida', cantidad: 250 })
    expect(() => anularFactura(db, 1, 1, f.id, 'Error')).toThrow(/quedan 50/)
    expect(obtenerFactura(db, 1, f.id).estado).toBe('confirmada')
    registrarMovimiento(db, 1, 1, { productoId: esencia, tipo: 'entrada', cantidad: 100 })
    anularFactura(db, 1, 1, f.id, 'Error')
    expect(() => anularFactura(db, 1, 1, f.id, 'Otra vez')).toThrow(/ya estaba anulada/)
  })

  it('una factura anulada libera su número para registrarla bien', () => {
    const f = guardarBorrador(db, 1, 1, factura())
    confirmarFactura(db, 1, 1, f.id)
    anularFactura(db, 1, 1, f.id, 'Mal digitada')
    expect(() => guardarBorrador(db, 1, 1, factura())).not.toThrow()
  })
})

describe('órdenes e informes', () => {
  it('recibir una orden crea un borrador de factura y no suma stock hasta confirmar', () => {
    const p = guardarProducto(db, 1, 1, producto({ nombre: 'Jabón', precio: 9000, costo: 4000, proveedorId: proveedor, stockMinimo: 10 }))
    const o = crearOrden(db, 1, proveedor, [{ productoId: p.id, cantidad: 10 }])
    avanzarOrden(db, 1, 1, o.id)
    const r = avanzarOrden(db, 1, 1, o.id)
    expect(r.estado).toBe('Recibida')
    expect(r.facturaId).not.toBeNull()
    expect(obtenerProducto(db, 1, p.id).existencias).toBe(0)
    const f = obtenerFactura(db, 1, r.facturaId!)
    expect([f.estado, f.lineas[0].cantidad, f.lineas[0].subtotal]).toEqual(['borrador', 10, 40000])
  })

  it('el informe de compras suma solo facturas confirmadas', () => {
    const hoy = new Date()
    const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
    const f = guardarBorrador(db, 1, 1, factura({ fecha, flete: 5000, iva: 19000 }))
    expect(calcularInforme(db, 1, 'compras', 'mes').total).toBe(0)
    confirmarFactura(db, 1, 1, f.id)
    expect(calcularInforme(db, 1, 'compras', 'mes').total).toBe(124000)
    anularFactura(db, 1, 1, f.id, 'Error')
    expect(calcularInforme(db, 1, 'compras', 'mes').total).toBe(0)
  })
})
