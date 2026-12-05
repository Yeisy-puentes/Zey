// Etapa 3: tipos y unidades por empresa, márgenes, catálogo con pestañas, kárdex y módulo de Fragancias.
import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { baseDePrueba } from './base-de-prueba'
import {
  cambiarModuloFragancias, exigirFragancias, guardarMargenes, guardarTipo, guardarUnidad, idTipo, idUnidad,
  leerMargenes, listarTipos, listarUnidades, moduloFragancias, prepararEmpresa, quitarTipo, quitarUnidad
} from '../src/main/db/repositorios/inventario'
import { guardarProducto, listarMovimientos, listarProductos, obtenerProducto, quitarProducto, registrarMovimiento } from '../src/main/db/repositorios/productos'
import { obtenerFragancias } from '../src/main/db/repositorios/fragancias'
import { cargarSesion } from '../src/main/db/repositorios/autenticacion'
import { puedeVer } from '../src/compartido/permisos'
import type { DatosProducto } from '../src/compartido/tipos'

let db: Database.Database
beforeEach(() => { db = baseDePrueba() })

const base = (d: Partial<DatosProducto>): DatosProducto => ({
  nombre: 'Prueba', categoriaId: null, codigo: '', codigoBarras: '', precio: 0, costo: 0, existencias: 0, stockMinimo: 0,
  lote: '', vence: '', proveedorId: null, ...d
})

describe('tipos y unidades configurables', () => {
  it('cada empresa trae los tipos y unidades por defecto', () => {
    expect(listarTipos(db, 1).map((t) => [t.nombre, t.clave, t.seVende])).toEqual([
      ['Productos terminados', 'terminado', true], ['Esencias', 'esencia', false], ['Envases', 'envase', false], ['Otros insumos', 'insumo', false]
    ])
    expect(listarUnidades(db, 1).map((u) => u.abreviatura)).toEqual(['und', 'ml'])
  })

  it('una empresa sin Fragancias tiene el tipo Esencias oculto', () => {
    db.prepare("INSERT INTO empresas (id, nombre, tipo) VALUES (5, 'Ferretería', 'Ferretería')").run()
    prepararEmpresa(db, 5, false)
    expect(listarTipos(db, 5).find((t) => t.clave === 'esencia')!.activo).toBe(false)
    expect(moduloFragancias(db, 5)).toBe(false)
  })

  it('se crean tipos y unidades propios, sin repetir nombres', () => {
    const kg = guardarUnidad(db, 1, { nombre: 'Kilogramo', abreviatura: 'kg', activo: true })
    const t = guardarTipo(db, 1, { nombre: 'Repuestos', unidadId: kg.id, seVende: true, activo: true })
    expect(t.clave).toBeNull()
    expect(() => guardarTipo(db, 1, { nombre: 'repuestos', unidadId: null, seVende: true, activo: true })).toThrow(/Ya hay/)
    expect(() => guardarUnidad(db, 1, { nombre: 'Kilo', abreviatura: 'KG', activo: true })).toThrow(/Ya hay/)
  })

  it('los del sistema no se borran; los propios solo si no tienen productos', () => {
    expect(() => quitarTipo(db, 1, idTipo(db, 1, 'envase'))).toThrow(/ocultarlo/)
    expect(() => quitarUnidad(db, 1, idUnidad(db, 1, 'ml'))).toThrow()
    const t = guardarTipo(db, 1, { nombre: 'Bebidas', unidadId: null, seVende: true, activo: true })
    guardarProducto(db, 1, 1, base({ nombre: 'Agua', tipoId: t.id, precio: 2000 }))
    expect(() => quitarTipo(db, 1, t.id)).toThrow(/tiene 1 producto/)
  })

  it('Productos terminados siempre se vende', () => {
    const t = listarTipos(db, 1)[0]
    expect(() => guardarTipo(db, 1, { ...t, seVende: false })).toThrow()
  })
})

describe('catálogo único', () => {
  it('Vender ve solo lo que se vende; Productos ve todos los tipos visibles', () => {
    const venta = listarProductos(db, 1)
    const todos = listarProductos(db, 1, 'todos')
    expect(venta.every((p) => p.seVende)).toBe(true)
    expect(todos.some((p) => p.tipoClave === 'esencia' && p.unidad === 'ml')).toBe(true)
    expect(todos.some((p) => p.tipoClave === 'envase')).toBe(true)
    expect(todos.length).toBeGreaterThan(venta.length)
  })

  it('un insumo no necesita precio; un producto que se vende sí', () => {
    const insumo = guardarProducto(db, 1, 1, base({ nombre: 'Cinta de regalo', tipoId: idTipo(db, 1, 'insumo'), costo: 1500, existencias: 20 }))
    expect(insumo.unidad).toBe('und')
    expect(() => guardarProducto(db, 1, 1, base({ nombre: 'Crema', precio: 0 }))).toThrow(/precio/)
  })

  it('una esencia nueva queda en ml y aparece en Fragancias', () => {
    const e = guardarProducto(db, 1, 1, base({ nombre: 'Coco', tipoId: idTipo(db, 1, 'esencia'), costo: 280, existencias: 500 }))
    expect(e.unidad).toBe('ml')
    const f = obtenerFragancias(db, 1).esencias.find((x) => x.nombre === 'Coco')!
    expect(f.mlEnBodega).toBe(500)
    expect(f.costoPorMl).toBe(280)
  })

  it('una esencia de Fragancias no cambia de tipo ni se quita, y su nombre se sincroniza', () => {
    const esencia = listarProductos(db, 1, 'todos').find((p) => p.esenciaId)!
    expect(() => guardarProducto(db, 1, 1, { ...base(esencia), id: esencia.id, tipoId: idTipo(db, 1, 'insumo') })).toThrow(/Fragancias/)
    expect(() => quitarProducto(db, 1, esencia.id)).toThrow(/Fragancias/)
    guardarProducto(db, 1, 1, { ...base(esencia), id: esencia.id, tipoId: esencia.tipoId, unidadId: esencia.unidadId, nombre: 'Floral renovado' })
    expect(obtenerFragancias(db, 1).esencias.find((x) => x.id === esencia.esenciaId)!.nombre).toBe('Floral renovado')
  })
})

describe('márgenes', () => {
  it('el producto usa su margen, si no el de la categoría, si no el general', () => {
    const cat = leerMargenes(db, 1).categorias[0]
    const p = guardarProducto(db, 1, 1, base({ nombre: 'X', categoriaId: cat.id, precio: 1000, costo: 600 }))
    expect(p.margenEfectivo).toBe(50)
    guardarMargenes(db, 1, { general: 40, categorias: [{ id: cat.id, margen: 80 }] })
    expect(obtenerProducto(db, 1, p.id).margenEfectivo).toBe(80)
    const propio = guardarProducto(db, 1, 1, { ...base(p), id: p.id, margen: 25 })
    expect(propio.margenEfectivo).toBe(25)
  })

  it('no acepta márgenes negativos o absurdos', () => {
    expect(() => guardarMargenes(db, 1, { general: -5, categorias: [] })).toThrow()
    expect(() => guardarProducto(db, 1, 1, base({ nombre: 'Y', precio: 10, margen: 5000 }))).toThrow()
  })
})

describe('kárdex', () => {
  it('lista los movimientos con costo, usuario y saldo después de cada uno', () => {
    const p = guardarProducto(db, 1, 1, base({ nombre: 'Jabón', precio: 9000, costo: 4000, existencias: 10 }))
    registrarMovimiento(db, 1, 1, { productoId: p.id, tipo: 'salida', cantidad: 3, nota: 'Dañados' })
    registrarMovimiento(db, 1, 1, { productoId: p.id, tipo: 'ajuste', cantidad: 9 })
    const k = listarMovimientos(db, 1, p.id)
    expect(k.map((m) => [m.tipo, m.cantidad, m.saldo, m.costoUnitario])).toEqual([
      ['ajuste', 2, 9, 4000], ['salida', -3, 7, 4000], ['entrada', 10, 10, 4000]
    ])
    expect(k[1].nota).toBe('Dañados')
    expect(k[0].usuario).toBe('Administración')
  })

  it('los movimientos de venta no se registran a mano', () => {
    const p = listarProductos(db, 1)[0]
    expect(() => registrarMovimiento(db, 1, 1, { productoId: p.id, tipo: 'venta' as never, cantidad: 1 })).toThrow()
  })
})

describe('módulo de Fragancias', () => {
  it('apagado: no se ve en el menú y el backend lo rechaza; los datos se conservan', () => {
    cambiarModuloFragancias(db, 1, false)
    const s = cargarSesion(db, 1, 1)
    expect(s.modulos.fragancias).toBe(false)
    expect(puedeVer('/fragancias', ['editar_productos'], s.modulos)).toBe(false)
    expect(() => exigirFragancias(db, 1)).toThrow(/apagado/)
    cambiarModuloFragancias(db, 1, true)
    expect(obtenerFragancias(db, 1).esencias.length).toBeGreaterThan(0)
    expect(puedeVer('/fragancias', ['editar_productos'], cargarSesion(db, 1, 1).modulos)).toBe(true)
  })
})
