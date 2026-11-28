// Diálogo "Nuevo frasco" (y editar): nombre, forma con vista previa, costo, lo que suma al precio y stock.
import { useEffect, useState, type FormEvent } from 'react'
import type { FormaFrasco, Frasco } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { FORMAS_FRASCO, LISTA_FORMAS } from '@compartido/formasFrasco'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'

interface Props {
  abierto: boolean
  frasco: Frasco | null
  onCerrar: () => void
  onGuardado: (esNuevo: boolean) => void
}

const CAMPO = { height: 44, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card)', color: 'var(--text)', padding: '0 10px', fontSize: 15, width: '100%' }
const ETIQUETA = { display: 'flex', flexDirection: 'column' as const, gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }

export default function DialogoFrasco({ abierto, frasco, onCerrar, onGuardado }: Props): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [forma, setForma] = useState<FormaFrasco>('redondo')
  const [costo, setCosto] = useState('')
  const [extra, setExtra] = useState('')
  const [stock, setStock] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setNombre(frasco?.nombre ?? '')
    setForma(frasco?.forma ?? 'redondo')
    setCosto(frasco ? formatoMiles(frasco.costo) : '')
    setExtra(frasco ? formatoMiles(frasco.valorExtra) : '')
    setStock(frasco ? String(frasco.stock) : '')
    setError('')
  }, [abierto, frasco])

  const dinero = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    const d = e.target.value.replace(/\D/g, '')
    set(d ? formatoMiles(parseInt(d, 10)) : '')
  }

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const n = nombre.trim() || `Frasco ${FORMAS_FRASCO[forma].etiqueta.toLowerCase()}`
    try {
      await pedir(zey.fragancias.guardarFrasco({ id: frasco?.id, nombre: n, forma, costo: leerEntero(costo), valorExtra: leerEntero(extra), stock: leerEntero(stock) }))
      onGuardado(!frasco)
    } catch (err) {
      setError(mensajeDe(err))
    }
  }

  const f = FORMAS_FRASCO[forma]
  const titulo = frasco ? 'Editar frasco' : 'Nuevo frasco'

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 620, display: 'flex', flexWrap: 'wrap', gap: 20 }}>
      <div aria-hidden="true" style={{ flex: '1 1 150px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', minHeight: 220, borderRadius: 18, background: 'var(--card)', paddingBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ width: Math.round(30 * f.escala), height: 22, borderRadius: 6, background: f.tapa, transition: 'all .3s' }} />
          <div style={{ width: 18, height: 8, background: 'rgba(var(--ov),.35)' }} />
          <div style={{ width: Math.round(70 * f.escala), height: 130, border: '2px solid rgba(var(--ov),.6)', background: 'rgba(var(--ov),.14)', borderRadius: f.radio, clipPath: f.recorte, transition: 'all .35s cubic-bezier(.2,.8,.2,1)' }} />
        </div>
      </div>
      <form onSubmit={guardar} style={{ flex: '2 1 300px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        <label style={{ ...ETIQUETA, fontSize: 13 }}>Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Frasco redondo dorado" style={{ ...CAMPO, height: 46 }} autoFocus />
        </label>
        <div role="group" aria-labelledby="forma-frasco" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span id="forma-frasco" style={{ fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>Forma</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {LISTA_FORMAS.map((k) => (
              <button key={k} type="button" aria-pressed={k === forma} onClick={() => setForma(k)}
                style={{ height: 40, padding: '0 12px', borderRadius: 10, border: `2px solid ${k === forma ? '#FFB627' : 'transparent'}`, background: 'var(--card)', color: 'var(--text)', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                {FORMAS_FRASCO[k].etiqueta}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 8 }}>
          <label style={ETIQUETA}>Costo<input inputMode="numeric" value={costo} onChange={dinero(setCosto)} placeholder="5.000" style={CAMPO} /></label>
          <label style={ETIQUETA}>Suma al precio<input inputMode="numeric" value={extra} onChange={dinero(setExtra)} placeholder="10.000" style={CAMPO} /></label>
          <label style={ETIQUETA}>Stock<input type="number" min={0} step={1} value={stock} onChange={(e) => setStock(e.target.value)} placeholder="30" style={CAMPO} /></label>
        </div>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar frasco</button>
        </div>
      </form>
    </Dialogo>
  )
}
