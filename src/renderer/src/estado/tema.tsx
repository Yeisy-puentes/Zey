// Tema de la app: se lee y se guarda en la tabla configuracion (clave "tema").
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { NombreTema } from '@compartido/tipos'
import { pedir, zey } from '@/api'

export const TEMAS: { id: NombreTema; nombre: string; descripcion: string; muestra: { bg: string; card: string; acc: string; mancha: string } }[] = [
  { id: 'morado', nombre: 'Morado vivo', descripcion: 'El original: morado con colores vivos.', muestra: { bg: '#14112B', card: '#201C3D', acc: '#9B5DE5', mancha: 'rgba(155,93,229,.8)' } },
  { id: 'electrico', nombre: 'Azul eléctrico', descripcion: 'Azul noche con un azul brillante.', muestra: { bg: '#060B22', card: '#0E1838', acc: '#2F6BFF', mancha: 'rgba(47,107,255,.9)' } },
  { id: 'oceano', nombre: 'Azul océano', descripcion: 'Azul profundo con turquesa, tranquilo.', muestra: { bg: '#03202D', card: '#082F41', acc: '#0EA5B2', mancha: 'rgba(14,165,178,.9)' } },
  { id: 'energia', nombre: 'Azul con energía', descripcion: 'Azul con mango y coral para resaltar.', muestra: { bg: '#0A1636', card: '#12224D', acc: '#2F6BFF', mancha: 'rgba(255,182,39,.9)' } },
  { id: 'claro', nombre: 'Claro', descripcion: 'Fondo claro para lugares con mucha luz.', muestra: { bg: '#EDF2FA', card: '#FFFFFF', acc: '#2F6BFF', mancha: 'rgba(47,107,255,.5)' } }
]

const VALIDOS = TEMAS.map((t) => t.id)

interface ContextoTema {
  tema: NombreTema
  /** Cambia y guarda el tema (necesita sesión con permiso de Ajustes). */
  cambiarTema: (t: NombreTema) => Promise<void>
  /** Solo muestra un tema, sin guardarlo (vista previa del asistente). */
  probarTema: (t: NombreTema) => void
}

const Contexto = createContext<ContextoTema>({ tema: 'morado', cambiarTema: async () => {}, probarTema: () => {} })

export function aplicarTema(t: NombreTema): void {
  const raiz = document.documentElement
  for (const v of VALIDOS) raiz.classList.remove(`t-${v}`)
  raiz.classList.add(`t-${t}`)
}

/** El tema inicial viene del estado de inicio (antes de entrar). `claveSesion` cambia al entrar, salir o cambiar de empresa: cada empresa tiene su tema. */
export function ProveedorTema({ inicial, claveSesion, children }: { inicial: NombreTema; claveSesion: string; children: ReactNode }): JSX.Element {
  const [tema, setTema] = useState<NombreTema>(inicial)

  useEffect(() => { setTema(inicial); aplicarTema(inicial) }, [inicial])

  useEffect(() => {
    if (!claveSesion) return
    pedir(zey.configuracion.leer('tema'))
      .then((v) => {
        const t = VALIDOS.includes(v as NombreTema) ? (v as NombreTema) : 'morado'
        setTema(t)
        aplicarTema(t)
      })
      .catch(() => {})
  }, [claveSesion])

  const cambiarTema = useCallback(async (t: NombreTema) => {
    setTema(t)
    aplicarTema(t)
    await pedir(zey.configuracion.guardar('tema', t))
  }, [])

  const probarTema = useCallback((t: NombreTema) => { setTema(t); aplicarTema(t) }, [])

  return <Contexto.Provider value={{ tema, cambiarTema, probarTema }}>{children}</Contexto.Provider>
}

export const useTema = (): ContextoTema => useContext(Contexto)
