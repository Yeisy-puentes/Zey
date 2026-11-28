// Ajustes: Apariencia (5 temas), Catálogo, Roles y usuarios, Empresa, Copias en Drive y Versión.
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { TEMAS, useTema } from '@/estado/tema'
import Catalogo from './Catalogo'
import RolesUsuarios from './RolesUsuarios'
import Empresa from './Empresa'
import CopiasDrive from './CopiasDrive'
import Version from './Version'

// [nombre, color, etapa en la que llega (null = ya está)]
const SECCIONES: [string, string, number | null][] = [
  ['Apariencia', '#9B5DE5', null],
  ['Catálogo', '#F15BB5', null],
  ['Roles y usuarios', '#4CC9F0', null],
  ['Empresa', '#FFB627', null],
  ['Copias en Drive', '#2EE6A8', null],
  ['Versión y actualizaciones', '#FF6B6B', null]
]

export default function Ajustes(): JSX.Element {
  const { tema, cambiarTema } = useTema()
  // Se puede abrir una sección directo, por ejemplo desde el aviso de versión nueva (#/ajustes?seccion=5).
  const busqueda = useLocation().search
  const desdeEnlace = (): number => {
    const n = Number(new URLSearchParams(busqueda).get('seccion') ?? 0)
    return Number.isInteger(n) && n >= 0 && n < SECCIONES.length ? n : 0
  }
  const [seccion, setSeccion] = useState(desdeEnlace)
  useEffect(() => { if (busqueda) setSeccion(desdeEnlace()) }, [busqueda]) // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState('')

  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="entra">
        <h1 className="titulo-pagina">Ajustes</h1>
        <p className="subtitulo-pagina">Todo se configura aquí: apariencia, catálogo, usuarios, copias y datos de tu empresa.</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <div role="group" aria-label="Secciones de ajustes" style={{ flex: '1 1 220px', maxWidth: 260, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {SECCIONES.map(([nombre, color, etapa], i) => {
            const on = i === seccion
            return (
              <button key={nombre} type="button" aria-pressed={on} onClick={() => setSeccion(i)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 54, padding: '0 16px', borderRadius: 18, border: 0, fontSize: 15, fontWeight: 800, cursor: 'pointer', textAlign: 'left', background: on ? '#FFB627' : 'var(--card)', color: on ? '#14112B' : 'var(--text)', transition: 'all .25s' }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 4, background: color }} />
                <span style={{ flex: 1 }}>{nombre}</span>
                {etapa && <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.75 }}>Etapa {etapa}</span>}
              </button>
            )
          })}
        </div>

        <div style={{ flex: '999 1 600px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {seccion === 0 ? (
            <section className="tarjeta aparece" style={{ padding: 22, gap: 16 }}>
              <div>
                <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Tema de Zey</h2>
                <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>Se aplica a toda la app. Los colores de estado no cambian: menta bien, amarillo stock bajo, coral agotado.</p>
              </div>
              <div role="group" aria-label="Temas" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 12 }}>
                {TEMAS.map((t) => {
                  const sel = t.id === tema
                  return (
                    <button key={t.id} type="button" className="lift" aria-pressed={sel}
                      onClick={() => cambiarTema(t.id).then(() => setError('')).catch(() => setError('No se pudo guardar el tema.'))}
                      style={{ textAlign: 'left', cursor: 'pointer', borderRadius: 20, padding: 10, border: `3px solid ${sel ? '#2EE6A8' : 'transparent'}`, background: 'var(--card2)', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <span aria-hidden="true" style={{ height: 110, borderRadius: 14, background: t.muestra.bg, padding: 10, display: 'flex', gap: 8, position: 'relative', overflow: 'hidden' }}>
                        <span style={{ position: 'absolute', width: 90, height: 90, borderRadius: '50%', right: -20, top: -30, background: t.muestra.mancha, filter: 'blur(14px)' }} />
                        <span style={{ width: '30%', borderRadius: 8, background: t.muestra.card }} />
                        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <span style={{ height: 12, width: '70%', borderRadius: 4, background: t.id === 'claro' ? '#10213A' : '#FFFFFF' }} />
                          <span style={{ flex: 1, borderRadius: 8, background: t.muestra.card, display: 'flex', alignItems: 'flex-end', gap: 4, padding: 6 }}>
                            <span style={{ flex: 1, height: '40%', borderRadius: 3, background: '#2EE6A8' }} />
                            <span style={{ flex: 1, height: '70%', borderRadius: 3, background: t.muestra.acc }} />
                            <span style={{ flex: 1, height: '55%', borderRadius: 3, background: '#FFB627' }} />
                          </span>
                        </span>
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <strong style={{ fontSize: 15 }}>{t.nombre}</strong>
                        {sel && <span style={{ padding: '3px 10px', borderRadius: 999, background: '#2EE6A8', color: '#14112B', fontSize: 12, fontWeight: 800, animation: 'pop .25s both' }}>En uso</span>}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{t.descripcion}</span>
                    </button>
                  )
                })}
              </div>
              {error && <div role="alert" className="aviso-error">{error}</div>}
            </section>
          ) : seccion === 1 ? <Catalogo />
            : seccion === 2 ? <RolesUsuarios />
            : seccion === 3 ? <Empresa />
            : seccion === 4 ? <CopiasDrive />
            : <Version />}
        </div>
      </div>
    </main>
  )
}
