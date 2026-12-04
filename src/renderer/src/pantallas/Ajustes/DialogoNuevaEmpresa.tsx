// Diálogo para crear otra empresa en la misma app. Quien la crea queda con el rol de Administrador.
import { useEffect, useState, type FormEvent } from 'react'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'

const TIPOS = ['Perfumería', 'Ferretería', 'Tienda', 'Droguería', 'Otra']

interface Props {
  abierto: boolean
  /** Nombre de la empresa actual (de donde se copian categorías y fragancias). */
  actual: string
  onCerrar: () => void
  onCreada: (nombre: string) => void
}

export default function DialogoNuevaEmpresa({ abierto, actual, onCerrar, onCreada }: Props): JSX.Element | null {
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState('Tienda')
  const [categorias, setCategorias] = useState(true)
  const [fragancias, setFragancias] = useState(false)
  const [error, setError] = useState('')
  const [creando, setCreando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    setNombre(''); setTipo('Tienda'); setCategorias(true); setFragancias(false); setError('')
  }, [abierto])

  const crear = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!nombre.trim()) { setError('Escribe el nombre de la empresa.'); return }
    setCreando(true)
    try {
      await pedir(zey.empresas.crear({ nombre, tipo, copiarCategorias: categorias, copiarFragancias: fragancias }))
      onCreada(nombre.trim())
    } catch (err) { setError(mensajeDe(err)) } finally { setCreando(false) }
  }

  const caja = { display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', borderRadius: 14, background: 'rgba(var(--ov),.05)', cursor: 'pointer', fontSize: 14 }
  return (
    <Dialogo abierto={abierto} titulo="Agregar empresa" onCerrar={onCerrar} estiloPanel={{ maxWidth: 520 }}>
      <form onSubmit={crear} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Agregar empresa</h2>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted)' }}>Tendrá sus propios productos, ventas, usuarios y tema. Tú quedas con el rol de Administrador.</p>
        <label className="etiqueta-campo">Nombre<input className="campo" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Tienda Norte" autoFocus aria-invalid={!!error && !nombre.trim()} /></label>
        <label className="etiqueta-campo">Tipo de negocio
          <Lista className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {TIPOS.map((t) => <option key={t}>{t}</option>)}
          </Lista>
        </label>
        <label style={caja}>
          <input type="checkbox" checked={categorias} onChange={() => setCategorias(!categorias)} style={{ width: 20, height: 20, accentColor: '#2EE6A8', marginTop: 1 }} />
          <span><strong style={{ display: 'block' }}>Copiar las categorías de {actual}</strong><span style={{ color: 'var(--muted)', fontSize: 13 }}>Luego puedes cambiarlas en Ajustes · Catálogo.</span></span>
        </label>
        <label style={caja}>
          <input type="checkbox" checked={fragancias} onChange={() => setFragancias(!fragancias)} style={{ width: 20, height: 20, accentColor: '#2EE6A8', marginTop: 1 }} />
          <span><strong style={{ display: 'block' }}>Copiar la configuración de fragancias</strong><span style={{ color: 'var(--muted)', fontSize: 13 }}>Esencias, porcentajes, tamaños, precios y frascos, sin existencias.</span></span>
        </label>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          <button type="button" onClick={onCerrar} style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
          <button type="submit" disabled={creando} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>{creando ? 'Creando…' : 'Crear empresa'}</button>
        </div>
      </form>
    </Dialogo>
  )
}
