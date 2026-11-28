// Estado de inicio: asistente de primer uso, inicio de sesión y permisos del usuario.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { DatosAsistente, EstadoInicio, Sesion } from '@compartido/tipos'
import type { Permiso } from '@compartido/permisos'
import { pedir, zey } from '@/api'

interface ContextoSesion {
  cargando: boolean
  inicio: EstadoInicio | null
  sesion: Sesion | null
  error: string
  puede: (p: Permiso) => boolean
  entrar: (empresaId: number, usuario: string, clave: string) => Promise<void>
  completarAsistente: (d: DatosAsistente) => Promise<void>
  salir: () => Promise<void>
  /** Pasa a otra empresa a la que la persona tiene acceso (sin pedir la contraseña otra vez). */
  cambiarEmpresa: (empresaId: number) => Promise<void>
  /** Vuelve a leer la sesión (por ejemplo, si cambiaron los permisos del propio rol o el nombre de la empresa). */
  refrescar: () => Promise<void>
}

const Contexto = createContext<ContextoSesion | null>(null)

export function ProveedorSesion({ children }: { children: ReactNode }): JSX.Element {
  const [inicio, setInicio] = useState<EstadoInicio | null>(null)
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    try {
      const e = await pedir(zey.inicio.estado())
      setInicio(e)
      setSesion(e.sesion)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir la base de datos.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const valor: ContextoSesion = {
    cargando,
    inicio,
    sesion,
    error,
    puede: (p) => !!sesion?.permisos.includes(p),
    entrar: async (empresaId, usuario, clave) => {
      setSesion(await pedir(zey.sesion.entrar(empresaId, usuario, clave)))
    },
    completarAsistente: async (d) => {
      const s = await pedir(zey.asistente.completar(d))
      await cargar()
      setSesion(s)
    },
    cambiarEmpresa: async (empresaId) => {
      setSesion(await pedir(zey.sesion.cambiarEmpresa(empresaId)))
    },
    salir: async () => {
      await pedir(zey.sesion.salir())
      setSesion(null)
      await cargar()
    },
    refrescar: async () => {
      try { setSesion(await pedir(zey.sesion.actual())) } catch { /* si la sesión terminó, se queda la anterior hasta salir */ }
    }
  }

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSesion(): ContextoSesion {
  const c = useContext(Contexto)
  if (!c) throw new Error('useSesion fuera de ProveedorSesion')
  return c
}
