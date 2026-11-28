// Ajustes · Versión y actualizaciones: Zey avisa cuando hay una versión nueva; se descarga e instala solo si la persona lo pide.
import { useEffect, useState } from 'react'
import type { EstadoActualizacion } from '@compartido/tipos'
import { pedir, zey } from '@/api'

export function useActualizacion(): EstadoActualizacion | null {
  const [e, setE] = useState<EstadoActualizacion | null>(null)
  useEffect(() => {
    pedir(zey.actualizacion.estado()).then(setE).catch(() => {})
    return zey.actualizacion.alCambiar(setE)
  }, [])
  return e
}

const TEXTO: Record<EstadoActualizacion['estado'], string> = {
  desactivado: 'Las actualizaciones automáticas funcionan en la app instalada.',
  buscando: 'Buscando si hay una versión nueva…',
  'al-dia': 'Tienes la última versión.',
  disponible: 'Hay una versión nueva lista para descargar.',
  descargando: 'Descargando la versión nueva…',
  lista: 'La versión nueva está descargada. Reinicia Zey para instalarla.',
  error: 'No se pudo revisar si hay una versión nueva.'
}

export default function Version(): JSX.Element {
  const e = useActualizacion()
  if (!e) return <section className="tarjeta aparece">Cargando…</section>
  const boton = { height: 50, padding: '0 22px', borderRadius: 16, border: 0, fontWeight: 800, fontSize: 15, cursor: 'pointer' }

  return (
    <section className="tarjeta aparece" style={{ padding: 24, gap: 14 }}>
      <div>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Zey {e.version}</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
          Zey revisa al abrir si hay una versión nueva. Nunca se instala sola: tú decides cuándo.
        </p>
      </div>
      <div aria-live="polite" style={{ fontSize: 15, fontWeight: 700, color: e.estado === 'error' ? 'var(--badt)' : e.estado === 'disponible' || e.estado === 'lista' ? 'var(--warnt)' : 'var(--okt)' }}>
        {e.nueva && (e.estado === 'disponible' || e.estado === 'lista') ? `Versión ${e.nueva}: ` : ''}{e.mensaje && e.estado !== 'disponible' ? e.mensaje : TEXTO[e.estado]}
      </div>
      {e.estado === 'descargando' && (
        <div role="progressbar" aria-label="Descarga de la actualización" aria-valuemin={0} aria-valuemax={100} aria-valuenow={e.porcentaje ?? 0}
          style={{ height: 12, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${e.porcentaje ?? 0}%`, background: '#2EE6A8', borderRadius: 999, transition: 'width .4s' }} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {e.estado === 'disponible' && <button type="button" onClick={() => zey.actualizacion.descargar()} style={{ ...boton, background: '#2EE6A8', color: '#14112B' }}>Descargar versión {e.nueva}</button>}
        {e.estado === 'lista' && <button type="button" onClick={() => zey.actualizacion.instalar()} style={{ ...boton, background: '#FFB627', color: '#14112B' }}>Reiniciar e instalar</button>}
        {(e.estado === 'al-dia' || e.estado === 'error') && <button type="button" onClick={() => zey.actualizacion.buscar()} className="boton boton-borde" style={{ height: 50 }}>Buscar de nuevo</button>}
      </div>
    </section>
  )
}
