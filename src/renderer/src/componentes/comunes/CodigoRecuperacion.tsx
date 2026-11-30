// Código de recuperación de quien administra: cómo se muestra y el aviso para crearlo y guardarlo.
import { useEffect, useState } from 'react'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from './Dialogo'

const BOTON = { height: 48, padding: '0 18px', borderRadius: 14, border: 0, fontWeight: 800, fontSize: 14, cursor: 'pointer' }

/** El código en grande, con botón para copiarlo y la casilla "Ya lo guardé". */
export function MostrarCodigo({ codigo, guardado, onGuardado }: { codigo: string; guardado: boolean; onGuardado: (v: boolean) => void }): JSX.Element {
  const [copiado, setCopiado] = useState(false)
  const copiar = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(codigo); setCopiado(true) } catch { setCopiado(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div aria-label="Código de recuperación" className="numeros"
        style={{ padding: '16px 14px', borderRadius: 16, background: 'rgba(var(--ov),.08)', border: '2px dashed #FFB627', textAlign: 'center', fontSize: 24, fontWeight: 800, letterSpacing: '.06em', userSelect: 'all', wordBreak: 'break-all' }}>
        {codigo}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={copiar} style={{ ...BOTON, height: 40, background: 'rgba(var(--ov),.08)', color: 'var(--text)', border: '1px solid rgba(var(--ov),.2)' }}>Copiar</button>
        <span role="status" style={{ fontSize: 13, color: 'var(--okt)', fontWeight: 700 }}>{copiado ? 'Copiado. Pégalo en un lugar seguro.' : ''}</span>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
        Escríbelo en papel o guárdalo donde guardas tus contraseñas. Zey no lo vuelve a mostrar.
        Con él, quien administra puede ponerse una contraseña nueva desde “Olvidé mi contraseña”.
      </p>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
        <input type="checkbox" checked={guardado} onChange={(e) => onGuardado(e.target.checked)} style={{ width: 20, height: 20, accentColor: '#2EE6A8' }} />
        Ya guardé el código en un lugar seguro
      </label>
    </div>
  )
}

/** Diálogo con un código recién creado; solo se cierra con "Listo" cuando se marcó que se guardó. */
export function DialogoCodigoNuevo({ codigo, titulo, onCerrar }: { codigo: string | null; titulo: string; onCerrar: () => void }): JSX.Element | null {
  const [guardado, setGuardado] = useState(false)
  useEffect(() => setGuardado(false), [codigo])
  return (
    <Dialogo abierto={!!codigo} titulo={titulo} onCerrar={() => { if (guardado) onCerrar() }} estiloPanel={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>{titulo}</h2>
      {codigo && <MostrarCodigo codigo={codigo} guardado={guardado} onGuardado={setGuardado} />}
      <button type="button" onClick={onCerrar} disabled={!guardado}
        style={{ ...BOTON, background: 'var(--accent)', color: '#FFFFFF', opacity: guardado ? 1 : 0.5, cursor: guardado ? 'pointer' : 'not-allowed' }}>
        Listo
      </button>
    </Dialogo>
  )
}

/**
 * Si quien entra administra todas las empresas y todavía no hay código de recuperación
 * (instalación nueva o recién actualizada), se le pide crearlo una vez.
 */
export function AvisoCodigoRecuperacion(): JSX.Element | null {
  const [pedirlo, setPedirlo] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    pedir(zey.recuperacion.estado())
      .then((e) => setPedirlo(e.administrable && !e.tieneCodigo))
      .catch(() => setPedirlo(false))
  }, [])

  const crear = async (): Promise<void> => {
    try {
      setCodigo(await pedir(zey.recuperacion.generar()))
      setPedirlo(false)
    } catch (e) { setError(mensajeDe(e)) }
  }

  return (
    <>
      <Dialogo abierto={pedirlo} titulo="Código de recuperación" onCerrar={() => setPedirlo(false)} estiloPanel={{ maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Crea tu código de recuperación</h2>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>
          Si algún día olvidas tu contraseña, este código te deja poner una nueva sin perder nada.
          Se crea una sola vez y solo tú lo ves.
        </p>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => setPedirlo(false)} style={{ ...BOTON, flex: 1, background: 'transparent', color: 'var(--text)', border: '1px solid rgba(var(--ov),.2)' }}>Ahora no</button>
          <button type="button" onClick={crear} autoFocus style={{ ...BOTON, flex: 1, background: 'var(--accent)', color: '#FFFFFF' }}>Crear mi código</button>
        </div>
      </Dialogo>
      <DialogoCodigoNuevo codigo={codigo} titulo="Tu código de recuperación" onCerrar={() => setCodigo(null)} />
    </>
  )
}
