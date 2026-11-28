import { describe, expect, it } from 'vitest'
import { cifrarClave, tieneClave, verificarClave } from '../src/main/clave'
import { SECCIONES, puedeVer, rutaInicial } from '@compartido/permisos'
import { nivelCategoria } from '@compartido/reglas/stock'

describe('contraseñas', () => {
  it('se guardan cifradas y se verifican', () => {
    const h = cifrarClave('perfume123')
    expect(h).not.toContain('perfume123')
    expect(tieneClave(h)).toBe(true)
    expect(verificarClave('perfume123', h)).toBe(true)
    expect(verificarClave('Perfume123', h)).toBe(false)
  })
  it('cada cifrado usa una sal distinta', () => {
    expect(cifrarClave('perfume123')).not.toBe(cifrarClave('perfume123'))
  })
  it('exige al menos 6 caracteres', () => {
    expect(() => cifrarClave('123')).toThrow(/6 caracteres/)
  })
  it('el usuario inicial sin contraseña no puede entrar', () => {
    expect(tieneClave('!')).toBe(false)
    expect(verificarClave('', '!')).toBe(false)
  })
})

describe('permisos y menú', () => {
  const vendedor = ['vender', 'ver_productos', 'preparar_fragancias']
  const contador = ['informes', 'nomina']
  it('el vendedor ve Panel, Productos y Vender', () => {
    expect(SECCIONES.filter((s) => puedeVer(s.ruta, vendedor)).map((s) => s.nombre)).toEqual(['Panel', 'Productos', 'Vender'])
  })
  it('el contador no ve Vender ni Ajustes', () => {
    expect(puedeVer('/vender', contador)).toBe(false)
    expect(puedeVer('/ajustes', contador)).toBe(false)
    expect(puedeVer('/informes', contador)).toBe(true)
  })
  it('la app abre en Vender si se puede; si no, en la primera sección permitida', () => {
    expect(rutaInicial(vendedor)).toBe('/vender')
    expect(rutaInicial(contador)).toBe('/panel')
  })
})

describe('nivel de los estantes', () => {
  it('promedia existencias / mínimo de cada producto, hasta 100 % cada uno', () => {
    expect(nivelCategoria([{ existencias: 30, stockMinimo: 30 }, { existencias: 0, stockMinimo: 30 }])).toBe(50)
    expect(nivelCategoria([{ existencias: 90, stockMinimo: 30 }, { existencias: 15, stockMinimo: 30 }])).toBe(75)
  })
  it('sin productos el estante está en 0', () => expect(nivelCategoria([])).toBe(0))
})
