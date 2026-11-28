// Diálogo para crear o editar un proveedor.
import { useEffect, useState, type FormEvent } from 'react'
import type { Proveedor } from '@compartido/tipos'
import { leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'

interface Props {
  abierto: boolean
  proveedor: Proveedor | null
  onCerrar: () => void
  onGuardado: (p: Proveedor) => void
}

export default function DialogoProveedor({ abierto, proveedor, onCerrar, onGuardado }: Props): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [contacto, setContacto] = useState('')
  const [telefono, setTelefono] = useState('')
  const [dias, setDias] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setNombre(proveedor?.nombre ?? '')
    setContacto(proveedor?.contacto ?? '')
    setTelefono(proveedor?.telefono ?? '')
    setDias(proveedor ? String(proveedor.diasEntrega) : '')
    setError('')
  }, [abierto, proveedor])

  const guardar = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    try {
      onGuardado(await pedir(zey.proveedores.guardar({ id: proveedor?.id, nombre, contacto, telefono, diasEntrega: leerEntero(dias) })))
    } catch (err) { setError(mensajeDe(err)) }
  }

  const titulo = proveedor ? 'Editar proveedor' : 'Nuevo proveedor'
  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 520 }}>
      <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>{titulo}</h2>
        <label className="etiqueta-campo">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Distribuidora de fragancias" autoFocus /></label>
        <label className="etiqueta-campo">Qué surte o a quién buscar<input className="campo" value={contacto} onChange={(e) => setContacto(e.target.value)} placeholder="Perfumes mujer y hombre · Ana" /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
          <label className="etiqueta-campo">Teléfono / WhatsApp<input className="campo" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="300 123 4567" /></label>
          <label className="etiqueta-campo">Días de entrega<input className="campo" type="number" min={0} step={1} value={dias} onChange={(e) => setDias(e.target.value)} placeholder="3" /></label>
        </div>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar proveedor</button>
        </div>
      </form>
    </Dialogo>
  )
}
