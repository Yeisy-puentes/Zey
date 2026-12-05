// Etapa 5: combos, promociones y regalos con fragancias a preparar.
import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { baseDePrueba } from './base-de-prueba'
import { guardarPromocion, listarPromociones } from '../src/main/db/repositorios/catalogo'
import { anularVenta, cobrarVenta, cotizarCombo } from '../src/main/db/repositorios/ventas'
import { obtenerFragancias } from '../src/main/db/repositorios/fragancias'
import { guardarProducto, listarMovimientos, obtenerProducto } from '../src/main/db/repositorios/productos'
import { cambiarModuloFragancias } from '../src/main/db/repositorios/inventario'
import type { ConfiguracionFragancias, DatosProducto, LineaCobro } from '../src/compartido/tipos'

let db: Database.Database
let f: ConfiguracionFragancias
let crema: number

const producto = (d: Partial<DatosProducto>): DatosProducto => ({
  nombre: 'X', categoriaId: null, codigo: '', codigoBarras: '', precio: 10000, costo: 0, existencias: 0, stockMinimo: 0,
  lote: '', vence: '', proveedorId: null, ...d
})
const stockEsencia = (id: number): number => obtenerFragancias(db, 1).esencias.find((e) => e.id === id)!.mlEnBodega
const stockFrasco = (id: number): number => obtenerFragancias(db, 1).frascos.find((x) => x.id === id)!.stock

beforeEach(() => {
  db = baseDePrueba()
  f = obtenerFragancias(db, 1)
  crema = guardarProducto(db, 1, 1, producto({ nombre: 'Crema combo', precio: 30000, costo: 12000, existencias: 10 })).id
})

function comboMadre(): number {
  return guardarPromocion(db, 1, {
    tipo: 'Combo', nombre: 'Día de la madre', incluye: '', precio: 120000,
    items: [{ tipo: 'producto', productoId: crema, cantidad: 1 }, { tipo: 'fragancia', cantidad: 1, tamanoMl: 100, nombre: 'Perfume 100 ml' }]
  }).id
}

function linea(promocionId: number, eleccion: Partial<{ porcentajeId: number | null; ml: number | null }> = {}, cantidad = 1): LineaCobro {
  const slot = listarPromociones(db, 1).find((p) => p.id === promocionId)!.items.find((i) => i.tipo === 'fragancia')!
  const t100 = f.tamanos.find((t) => t.ml === 100)!
  const pc30 = f.porcentajes.find((p) => p.valor === 30)!
  return {
    tipo: 'combo', promocionId, cantidad,
    fragancias: [{ itemId: slot.id!, esenciaId: f.esencias[0].id, frascoId: f.frascos[0].id, tamanoId: t100.id, porcentajeId: pc30.id, ...eleccion }]
  }
}

describe('armar combos', () => {
  it('guarda productos y fragancias a preparar', () => {
    const id = comboMadre()
    const p = listarPromociones(db, 1).find((x) => x.id === id)!
    expect(p.items.map((i) => [i.tipo, i.producto ?? i.nombre, i.cantidad])).toEqual([['producto', 'Crema combo', 1], ['fragancia', 'Perfume 100 ml', 1]])
    expect(p.porRearmar).toBe(false)
  })

  it('valida precio, ítems y tamaños; un regalo vale 0', () => {
    expect(() => guardarPromocion(db, 1, { tipo: 'Combo', nombre: 'Sin precio', incluye: '', precio: 0, items: [{ tipo: 'producto', productoId: crema, cantidad: 1 }] })).toThrow(/precio/)
    expect(() => guardarPromocion(db, 1, { tipo: 'Combo', nombre: 'Vacío', incluye: '', precio: 1000, items: [] })).toThrow(/al menos/)
    expect(() => guardarPromocion(db, 1, { tipo: 'Combo', nombre: 'Raro', incluye: '', precio: 1000, items: [{ tipo: 'fragancia', cantidad: 1, tamanoMl: 77 }] })).toThrow(/77 ml/)
    const r = guardarPromocion(db, 1, { tipo: 'Regalo', nombre: 'Muestra', incluye: '', precio: 5000, items: [{ tipo: 'producto', productoId: crema, cantidad: 1 }] })
    expect(r.precio).toBe(0)
  })

  it('sin el módulo de Fragancias no se pueden incluir fragancias a preparar', () => {
    cambiarModuloFragancias(db, 1, false)
    expect(() => comboMadre()).toThrow(/Fragancias/)
  })

  it('una promoción antigua solo con texto queda por rearmar y no se puede vender', () => {
    db.prepare("INSERT INTO promociones (empresa_id, tipo, nombre, incluye, precio) VALUES (1, 'Combo', 'Viejo', 'Perfume + crema', 50000)").run()
    const viejo = listarPromociones(db, 1).find((p) => p.nombre === 'Viejo')!
    expect(viejo.porRearmar).toBe(true)
    expect(() => cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'combo', promocionId: viejo.id, cantidad: 1, fragancias: [] }] })).toThrow(/ármala/)
  })
})

describe('vender un combo con fragancia preparada', () => {
  it('descuenta la crema, los ml de esencia según el porcentaje y el frasco', () => {
    const id = comboMadre()
    const e = f.esencias[0], fr = f.frascos[0]
    const antes = { ml: stockEsencia(e.id), frasco: stockFrasco(fr.id), crema: obtenerProducto(db, 1, crema).existencias }
    const r = cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [linea(id)] })
    expect(r.total).toBe(120000)
    expect(stockEsencia(e.id)).toBe(antes.ml - 30) // 100 ml al 30 %
    expect(stockFrasco(fr.id)).toBe(antes.frasco - 1)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(antes.crema - 1)
    expect(r.descuentos[0]).toContain('30 ml de')
  })

  it('acepta ml directos en lugar del porcentaje y multiplica por la cantidad', () => {
    const id = comboMadre()
    const e = f.esencias[0]
    const antes = stockEsencia(e.id)
    cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [linea(id, { porcentajeId: null, ml: 25 }, 2)] })
    expect(stockEsencia(e.id)).toBe(antes - 50)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(8)
  })

  it('cotiza costo y utilidad antes de confirmar', () => {
    const id = comboMadre()
    const e = f.esencias[0], fr = f.frascos[0]
    const c = cotizarCombo(db, 1, linea(id))
    // crema 12.000 + (30 ml × costo/ml + 70 ml × 40 de alcohol + frasco)
    const esperado = 12000 + 30 * e.costoPorMl + 70 * 40 + fr.costo
    expect(c.costo).toBe(esperado)
    expect(c.utilidad).toBe(120000 - esperado)
    expect(c.descuentos.map((d) => d.unidad)).toEqual(['und', 'ml', 'und'])
  })

  it('guarda el costo del momento en la venta y la anulación devuelve todo', () => {
    const id = comboMadre()
    const e = f.esencias[0], fr = f.frascos[0]
    const antes = { ml: stockEsencia(e.id), frasco: stockFrasco(fr.id) }
    const r = cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [linea(id)] })
    const d = db.prepare('SELECT tipo, promocion_id AS promocionId, costo_unitario AS costo FROM detalle_venta WHERE venta_id = ?').get(r.ventaId) as { tipo: string; promocionId: number; costo: number }
    expect([d.tipo, d.promocionId]).toEqual(['promocion', id])
    expect(d.costo).toBeGreaterThan(12000)
    anularVenta(db, 1, 1, r.ventaId)
    expect(stockEsencia(e.id)).toBe(antes.ml)
    expect(stockFrasco(fr.id)).toBe(antes.frasco)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(10)
  })

  it('no deja vender sin elegir la fragancia, ni con más ml que el frasco, ni si no alcanza', () => {
    const id = comboMadre()
    expect(() => cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'combo', promocionId: id, cantidad: 1, fragancias: [] }] })).toThrow(/Elige el olor/)
    expect(() => cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [linea(id, { porcentajeId: null, ml: 150 })] })).toThrow(/no pueden ser más/)
    expect(() => cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [linea(id, {}, 11)] })).toThrow(/No alcanza Crema combo/)
  })

  it('valida el stock sumando el combo con lo demás de la bandeja', () => {
    const id = comboMadre()
    const resto: LineaCobro[] = [{ tipo: 'producto', productoId: crema, cantidad: 10 }]
    expect(() => cotizarCombo(db, 1, linea(id), resto)).toThrow(/No alcanza Crema combo/)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(10)
  })
})

describe('regalos', () => {
  it('descuentan inventario, quedan en el kárdex como regalo y registran su costo', () => {
    const r = guardarPromocion(db, 1, { tipo: 'Regalo', nombre: 'Crema de cortesía', incluye: '', precio: 0, items: [{ tipo: 'producto', productoId: crema, cantidad: 1 }] })
    const venta = cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'producto', productoId: crema, cantidad: 1 }, { tipo: 'combo', promocionId: r.id, cantidad: 1, fragancias: [] }] })
    expect(venta.total).toBe(30000)
    expect(obtenerProducto(db, 1, crema).existencias).toBe(8)
    expect(listarMovimientos(db, 1, crema).map((m) => m.tipo).slice(0, 2)).toEqual(['regalo', 'venta'])
    const d = db.prepare("SELECT precio_unitario AS precio, costo_unitario AS costo FROM detalle_venta WHERE venta_id = ? AND tipo = 'promocion'").get(venta.ventaId) as { precio: number; costo: number }
    expect([d.precio, d.costo]).toEqual([0, 12000])
  })
})
