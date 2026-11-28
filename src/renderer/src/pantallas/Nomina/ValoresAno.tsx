// Valores del año para la nómina: cambian cada año, así que se configuran aquí (no están fijos en el código).
import { useEffect, useState, type FormEvent } from 'react'
import type { Nomina } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'

const CAMPO = { height: 42, borderRadius: 12, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 10px', fontSize: 14, width: '100%' }
const ETIQUETA = { display: 'flex', flexDirection: 'column' as const, gap: 5, fontSize: 12, fontWeight: 700, color: 'var(--muted)' }

export default function ValoresAno({ valores, onGuardado }: { valores: Nomina['parametros']; onGuardado: () => void }): JSX.Element {
  const [salud, setSalud] = useState('')
  const [pension, setPension] = useState('')
  const [auxilio, setAuxilio] = useState('')
  const [tope, setTope] = useState('')
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    setSalud(String(valores.saludPct).replace('.', ','))
    setPension(String(valores.pensionPct).replace('.', ','))
    setAuxilio(valores.auxilioMensual ? formatoMiles(valores.auxilioMensual) : '')
    setTope(valores.topeAuxilio ? formatoMiles(valores.topeAuxilio) : '')
  }, [valores])

  const pesos = (set: (v: string) => void) => (e: { target: { value: string } }) => { const d = e.target.value.replace(/\D/g, ''); set(d ? formatoMiles(parseInt(d, 10)) : '') }

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      await pedir(zey.nomina.guardarParametros({
        saludPct: Number(salud.replace(',', '.')), pensionPct: Number(pension.replace(',', '.')),
        auxilioMensual: leerEntero(auxilio), topeAuxilio: leerEntero(tope)
      }))
      setAviso({ ok: true, texto: 'Valores guardados. Los pagos ya registrados no cambian.' })
      onGuardado()
    } catch (err) { setAviso({ ok: false, texto: mensajeDe(err) }) }
  }

  return (
    <form onSubmit={guardar} className="tarjeta" style={{ borderRadius: 22, gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Valores del año</h2>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Revísalos cada enero: cambian con la ley.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
        <label style={ETIQUETA}>Salud (%)<input inputMode="decimal" value={salud} onChange={(e) => setSalud(e.target.value)} style={CAMPO} /></label>
        <label style={ETIQUETA}>Pensión (%)<input inputMode="decimal" value={pension} onChange={(e) => setPension(e.target.value)} style={CAMPO} /></label>
        <label style={ETIQUETA}>Auxilio de transporte mensual<input inputMode="numeric" value={auxilio} onChange={pesos(setAuxilio)} placeholder="0 = no se paga" style={CAMPO} /></label>
        <label style={ETIQUETA}>Solo si el salario no pasa de<input inputMode="numeric" value={tope} onChange={pesos(setTope)} placeholder="Sin tope" style={CAMPO} /></label>
      </div>
      <button type="submit" style={{ height: 42, borderRadius: 12, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar valores</button>
      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 13, fontWeight: 700, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}
    </form>
  )
}
