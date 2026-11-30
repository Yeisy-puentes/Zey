// Código de recuperación de quien administra (con la base real).
import { describe, expect, it } from 'vitest'
import { baseDePrueba } from './base-de-prueba'
import { completarAsistente, iniciarSesion } from '../src/main/db/repositorios/autenticacion'
import { listarCategorias } from '../src/main/db/repositorios/productos'
import { crearUsuario, listarRoles } from '../src/main/db/repositorios/usuarios'
import { crearCodigoRecuperacion, normalizarCodigo, recuperarConCodigo, tieneCodigoRecuperacion } from '../src/main/db/repositorios/recuperacion'

function instalar(): ReturnType<typeof baseDePrueba> {
  const db = baseDePrueba()
  completarAsistente(db, {
    empresa: 'Mi negocio', tipo: 'Perfumería', categorias: listarCategorias(db, 1),
    nombre: 'Dueña', usuario: 'duena', clave: 'clave123', tema: 'morado', ejemplo: true
  })
  return db
}

describe('código de recuperación', () => {
  it('no existe hasta que se crea, y tiene un formato fácil de copiar', () => {
    const db = instalar()
    expect(tieneCodigoRecuperacion(db)).toBe(false)
    const c = crearCodigoRecuperacion(db)
    expect(c).toMatch(/^ZEY(-[A-HJKMNP-Z2-9]{4}){4}$/)
    expect(tieneCodigoRecuperacion(db)).toBe(true)
  })

  it('pone una contraseña nueva a quien administra y cambia el código', () => {
    const db = instalar()
    const c = crearCodigoRecuperacion(db)
    // Da igual mayúsculas, espacios o guiones
    const escrito = ` ${c.toLowerCase().replace(/-/g, ' ')} `
    const nuevo = recuperarConCodigo(db, escrito, 'DUENA', 'nueva456')
    expect(nuevo).not.toBe(c)
    expect(() => iniciarSesion(db, 1, 'duena', 'clave123')).toThrow()
    expect(iniciarSesion(db, 1, 'duena', 'nueva456').usuario.usuario).toBe('duena')
    // El código usado ya no sirve
    expect(() => recuperarConCodigo(db, c, 'duena', 'otra7890')).toThrow(/no coinciden/)
  })

  it('no sirve con un código equivocado ni para quien no administra', () => {
    const db = instalar()
    const c = crearCodigoRecuperacion(db)
    const vendedor = listarRoles(db, 1).find((r) => !r.permisos.includes('ajustes'))!
    crearUsuario(db, 1, { nombre: 'Luis', usuario: 'luis', clave: 'luis1234', rolId: vendedor.id })
    expect(() => recuperarConCodigo(db, 'ZEY-AAAA-AAAA-AAAA-AAAA', 'duena', 'nueva456')).toThrow(/no coinciden/)
    expect(() => recuperarConCodigo(db, c, 'luis', 'nueva456')).toThrow(/no coinciden/)
    expect(() => recuperarConCodigo(db, c, 'nadie', 'nueva456')).toThrow(/no coinciden/)
    expect(() => recuperarConCodigo(db, c, 'duena', '123')).toThrow(/al menos/)
  })

  it('generar otro código invalida el anterior', () => {
    const db = instalar()
    const viejo = crearCodigoRecuperacion(db)
    crearCodigoRecuperacion(db)
    expect(() => recuperarConCodigo(db, viejo, 'duena', 'nueva456')).toThrow(/no coinciden/)
    expect(normalizarCodigo('zey-ab cd')).toBe('ABCD')
  })
})
