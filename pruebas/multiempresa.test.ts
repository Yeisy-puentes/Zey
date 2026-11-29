// Multiempresa con la base real: cada empresa ve solo lo suyo y cada persona entra solo donde tiene acceso.
import { beforeEach, describe, expect, it } from 'vitest'
import type Database from 'better-sqlite3'
import { baseDePrueba } from './base-de-prueba'
import { completarAsistente, iniciarSesion } from '../src/main/db/repositorios/autenticacion'
import { crearEmpresa } from '../src/main/db/repositorios/empresa'
import * as usuarios from '../src/main/db/repositorios/usuarios'
import { listarCategorias, listarProductos } from '../src/main/db/repositorios/productos'
import { obtenerFragancias } from '../src/main/db/repositorios/fragancias'
import { cobrarVenta } from '../src/main/db/repositorios/ventas'
import { resumenPanel } from '../src/main/db/repositorios/panel'

let db: Database.Database
let admin: number
let tienda: number

const rolDe = (E: number, nombre: string): number => usuarios.listarRoles(db, E).find((r) => r.nombre === nombre)!.id

beforeEach(() => {
  db = baseDePrueba()
  const s = completarAsistente(db, {
    empresa: 'Perfumería Aroma', tipo: 'Perfumería', categorias: listarCategorias(db, 1),
    nombre: 'Ana', usuario: 'ana', clave: 'clave123', tema: 'morado', ejemplo: true
  })
  admin = s.usuario.id
  tienda = crearEmpresa(db, 1, admin, { nombre: 'Tienda Norte', tipo: 'Tienda', copiarCategorias: true, copiarFragancias: true })
})

describe('crear empresa', () => {
  it('quien la crea queda como administradora de las dos', () => {
    const s = iniciarSesion(db, tienda, 'ana', 'clave123')
    expect(s.empresa.nombre).toBe('Tienda Norte')
    expect(s.rol).toBe('Administrador')
    expect(s.empresas.map((e) => e.nombre)).toEqual(['Perfumería Aroma', 'Tienda Norte'])
  })
  it('copia categorías y fragancias, pero no inventario', () => {
    expect(listarCategorias(db, tienda).map((c) => c.nombre)).toEqual(listarCategorias(db, 1).map((c) => c.nombre))
    expect(listarProductos(db, tienda)).toHaveLength(0)
    const f = obtenerFragancias(db, tienda)
    expect(f.esencias.length).toBe(obtenerFragancias(db, 1).esencias.length)
    expect(f.esencias.every((e) => e.mlEnBodega === 0)).toBe(true)
    expect(f.frascos.every((x) => x.stock === 0)).toBe(true)
    expect(Object.keys(f.precios).length).toBe(Object.keys(obtenerFragancias(db, 1).precios).length)
  })
  it('no deja dos empresas con el mismo nombre', () => {
    expect(() => crearEmpresa(db, 1, admin, { nombre: 'tienda norte', tipo: '', copiarCategorias: false, copiarFragancias: false })).toThrow(/Ya hay/)
  })
})

describe('aislamiento entre empresas', () => {
  it('el panel y los productos de una empresa no muestran los de otra', () => {
    expect(resumenPanel(db, tienda).estantes).toHaveLength(0)
    expect(resumenPanel(db, 1).estantes.length).toBeGreaterThan(0)
  })
  it('no se puede vender en una empresa un producto de otra', () => {
    const p = listarProductos(db, 1).find((x) => x.existencias > 0)!
    expect(() => cobrarVenta(db, tienda, admin, { medioPago: 'Efectivo', lineas: [{ tipo: 'producto', productoId: p.id, cantidad: 1 }] })).toThrow(/ya no existe/)
  })
  it('una vendedora de la perfumería no entra a la tienda', () => {
    usuarios.crearUsuario(db, 1, { nombre: 'Luisa', usuario: 'luisa', clave: 'venta123', rolId: rolDe(1, 'Vendedor') })
    expect(iniciarSesion(db, 1, 'luisa', 'venta123').rol).toBe('Vendedor')
    expect(() => iniciarSesion(db, tienda, 'luisa', 'venta123')).toThrow('Usuario o contraseña incorrectos.')
  })
})

describe('accesos por empresa', () => {
  it('dar acceso a una persona existente, con un rol distinto en cada empresa', () => {
    const luisa = usuarios.crearUsuario(db, 1, { nombre: 'Luisa', usuario: 'luisa', clave: 'venta123', rolId: rolDe(1, 'Vendedor') })
    expect(usuarios.usuariosDisponibles(db, tienda, admin).map((u) => u.usuario)).toEqual(['luisa'])
    usuarios.darAcceso(db, tienda, admin, luisa.id, rolDe(tienda, 'Bodega'))
    expect(iniciarSesion(db, tienda, 'luisa', 'venta123').rol).toBe('Bodega')
    expect(iniciarSesion(db, 1, 'luisa', 'venta123').rol).toBe('Vendedor')
  })
  it('desactivar en una empresa no le quita la otra', () => {
    const luisa = usuarios.crearUsuario(db, 1, { nombre: 'Luisa', usuario: 'luisa', clave: 'venta123', rolId: rolDe(1, 'Vendedor') })
    usuarios.darAcceso(db, tienda, admin, luisa.id, rolDe(tienda, 'Vendedor'))
    usuarios.cambiarActivoUsuario(db, tienda, luisa.id, false, admin)
    expect(() => iniciarSesion(db, tienda, 'luisa', 'venta123')).toThrow()
    expect(iniciarSesion(db, 1, 'luisa', 'venta123').empresas.map((e) => e.nombre)).toEqual(['Perfumería Aroma'])
  })
  it('quien administra solo una empresa no ve ni toca a la gente de otra', () => {
    const luisa = usuarios.crearUsuario(db, 1, { nombre: 'Luisa', usuario: 'luisa', clave: 'venta123', rolId: rolDe(1, 'Vendedor') })
    usuarios.darAcceso(db, tienda, admin, luisa.id, rolDe(tienda, 'Vendedor'))
    const jefe = usuarios.crearUsuario(db, tienda, { nombre: 'Jefe tienda', usuario: 'jefe', clave: 'jefe1234', rolId: rolDe(tienda, 'Administrador') })
    // No ve la gente de la perfumería para invitarla
    expect(usuarios.usuariosDisponibles(db, tienda, jefe.id)).toHaveLength(0)
    // No puede cambiarle la contraseña a Luisa porque ella también entra a la perfumería
    expect(() => usuarios.cambiarClaveUsuario(db, tienda, jefe.id, luisa.id, 'nueva123')).toThrow(/Perfumería Aroma/)
    // La administradora de ambas sí puede
    usuarios.cambiarClaveUsuario(db, tienda, admin, luisa.id, 'nueva123')
    expect(iniciarSesion(db, 1, 'luisa', 'nueva123').usuario.usuario).toBe('luisa')
    // Las copias (que incluyen todo) solo las maneja quien administra todas
    expect(usuarios.esAdministradorGeneral(db, admin)).toBe(true)
    expect(usuarios.esAdministradorGeneral(db, jefe.id)).toBe(false)
  })
  it('cada empresa necesita su propio administrador', () => {
    expect(() => usuarios.cambiarRolUsuario(db, tienda, admin, rolDe(tienda, 'Vendedor'))).toThrow(/al menos un usuario activo con permiso de Ajustes/)
  })
})
