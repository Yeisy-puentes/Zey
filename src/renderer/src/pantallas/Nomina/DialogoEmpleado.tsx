// Diálogo para crear o editar un empleado: nombre, cargo, salario, comisión y el usuario de Zey con el que vende.
import { useEffect, useState, type FormEvent } from 'react'
import type { Empleado } from '@compartido/tipos'
import { formatoMiles, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'

interface Props {
  abierto: boolean
  empleado: Empleado | null
  onCerrar: () => void
  onGuardado: (texto: string) => void
}

export default function DialogoEmpleado({ abierto, empleado, onCerrar, onGuardado }: Props): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [cargo, setCargo] = useState('')
  const [salario, setSalario] = useState('')
  const [comision, setComision] = useState('')
  const [usuarioId, setUsuarioId] = useState('')
  const [usuarios, setUsuarios] = useState<{ id: number; nombre: string }[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setNombre(empleado?.nombre ?? '')
    setCargo(empleado?.cargo ?? '')
    setSalario(empleado ? formatoMiles(empleado.salarioMensual) : '')
    setComision(empleado ? String(empleado.comisionPct).replace('.', ',') : '')
    setUsuarioId(empleado?.usuarioId ? String(empleado.usuarioId) : '')
    setError('')
    pedir(zey.nomina.usuarios()).then(setUsuarios).catch(() => setUsuarios([]))
  }, [abierto, empleado])

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const pct = Number(comision.replace(',', '.') || '0')
    if (!Number.isFinite(pct)) { setError('Escribe la comisión como número, por ejemplo 3 o 2,5.'); return }
    try {
      const g = await pedir(zey.nomina.guardarEmpleado({
        id: empleado?.id, nombre, cargo, salarioMensual: leerEntero(salario), comisionPct: pct, usuarioId: usuarioId ? Number(usuarioId) : null
      }))
      onGuardado(empleado ? `Se guardaron los cambios de ${g.nombre}.` : `${g.nombre} ya está en la nómina.`)
    } catch (err) { setError(mensajeDe(err)) }
  }

  const desactivar = async (): Promise<void> => {
    if (!empleado) return
    try {
      await pedir(zey.nomina.cambiarActivo(empleado.id, false))
      onGuardado(`${empleado.nombre} salió de la nómina. Sus pagos anteriores quedan en el historial.`)
    } catch (err) { setError(mensajeDe(err)) }
  }

  const titulo = empleado ? 'Editar empleado' : 'Nuevo empleado'
  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 500 }}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        <label className="etiqueta-campo">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo" autoFocus /></label>
        <label className="etiqueta-campo">Cargo<input className="campo" value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Asesora de ventas" /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
          <label className="etiqueta-campo">Salario mensual
            <input className="campo" inputMode="numeric" value={salario} placeholder="1.600.000"
              onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); setSalario(d ? formatoMiles(parseInt(d, 10)) : '') }} />
          </label>
          <label className="etiqueta-campo">Comisión por ventas (%)<input className="campo" inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} placeholder="3" /></label>
        </div>
        <label className="etiqueta-campo">Usuario de Zey con el que vende
          <Lista className="campo" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)}>
            <option value="">No vende en Zey</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </Lista>
        </label>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>Las comisiones se calculan con las ventas que ese usuario registra en Vender.</p>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar</button>
        </div>
        {empleado && (
          <button type="button" onClick={desactivar} style={{ alignSelf: 'center', border: 0, background: 'none', color: 'var(--badt)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>
            Sacar de la nómina
          </button>
        )}
      </form>
    </Dialogo>
  )
}
