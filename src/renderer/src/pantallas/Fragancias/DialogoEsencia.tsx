// Diálogo para crear o editar una esencia: nombre, familia, color, costo por ml y ml en bodega.
import { useEffect, useState, type FormEvent } from 'react'
import type { Esencia } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'

const COLORES = ['#F15BB5', '#4CC9F0', '#9B5DE5', '#FF6B6B', '#FFB627', '#2EE6A8', '#C8915A', '#E0703A']

interface Props {
  abierto: boolean
  esencia: Esencia | null
  onCerrar: () => void
  onGuardado: (esNueva: boolean) => void
}

export default function DialogoEsencia({ abierto, esencia, onCerrar, onGuardado }: Props): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [familia, setFamilia] = useState('')
  const [color, setColor] = useState(COLORES[0])
  const [costo, setCosto] = useState('')
  const [ml, setMl] = useState('')
  const [capacidad, setCapacidad] = useState('1000')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setNombre(esencia?.nombre ?? '')
    setFamilia(esencia?.familia ?? '')
    setColor(esencia?.color ?? COLORES[0])
    setCosto(esencia ? formatoMiles(esencia.costoPorMl) : '')
    setMl(esencia ? String(esencia.mlEnBodega) : '')
    setCapacidad(esencia ? String(esencia.capacidadMl) : '1000')
    setError('')
  }, [abierto, esencia])

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!nombre.trim()) { setError('Escribe el nombre de la esencia.'); return }
    try {
      await pedir(zey.fragancias.guardarEsencia({
        id: esencia?.id, nombre, familia, color, costoPorMl: leerEntero(costo), mlEnBodega: leerEntero(ml), capacidadMl: leerEntero(capacidad)
      }))
      onGuardado(!esencia)
    } catch (err) {
      setError(mensajeDe(err))
    }
  }

  const titulo = esencia ? 'Editar esencia' : 'Nueva esencia'
  const fila = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10 }

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 560 }}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: '50%', background: color, boxShadow: `0 0 14px ${color}`, transition: 'background .3s' }} />
          {titulo}
        </h2>
        <div style={fila}>
          <label className="etiqueta-campo">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Vainilla oriental" autoFocus aria-invalid={!!error && !nombre.trim()} /></label>
          <label className="etiqueta-campo">Familia<input className="campo" value={familia} onChange={(e) => setFamilia(e.target.value)} placeholder="Mujer · oriental" /></label>
        </div>
        <div role="group" aria-labelledby="color-esencia" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span id="color-esencia" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Color</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {COLORES.map((c) => (
              <button key={c} type="button" aria-pressed={c === color} aria-label={`Color ${c}`} onClick={() => setColor(c)}
                style={{ width: 36, height: 36, borderRadius: '50%', background: c, cursor: 'pointer', border: c === color ? '3px solid var(--text)' : '3px solid transparent', boxShadow: c === color ? `0 0 12px ${c}` : 'none' }} />
            ))}
          </div>
        </div>
        <div style={fila}>
          <label className="etiqueta-campo">Costo por ml
            <input className="campo" inputMode="numeric" value={costo} onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setCosto(d ? formatoMiles(parseInt(d, 10)) : '') }} placeholder="350" />
          </label>
          <label className="etiqueta-campo">ml en bodega<input className="campo" type="number" min={0} step={1} value={ml} onChange={(e) => setMl(e.target.value)} placeholder="1000" /></label>
          <label className="etiqueta-campo">Capacidad (ml)<input className="campo" type="number" min={1} step={1} value={capacidad} onChange={(e) => setCapacidad(e.target.value)} /></label>
        </div>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar esencia</button>
        </div>
      </form>
    </Dialogo>
  )
}
