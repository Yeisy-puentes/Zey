// Ajustes · Copias en Drive (Ajustes.dc.html): conexión, copia ahora con barra de progreso,
// frecuencia, qué se sube, cuánto tiempo se guardan e historial con opción de restaurar.
import { useEffect, useState } from 'react'
import type { CopiaDrive } from '@compartido/tipos'
import { CONTENIDOS, FRECUENCIAS, RETENCIONES, cuandoCopia, tamanoTexto } from '@compartido/reglas/copias'
import { deTextoSqlite } from '@compartido/reglas/periodos'
import { mensajeDe, pedir, zey } from '@/api'
import { useDrive } from '@/estado/drive'
import { cascada } from '@/utilidades'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'

const SELECT = { height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.16)', background: 'var(--card2)', color: 'var(--text)', padding: '0 12px', fontSize: 14 }

function IconoNube({ subiendo }: { subiendo: boolean }): JSX.Element {
  return (
    <div style={{ position: 'relative', width: 86, height: 86, flex: 'none' }}>
      {/* El anillo gira solo mientras hay una copia en curso */}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '4px solid rgba(46,230,168,.25)', borderTopColor: '#2EE6A8', animation: subiendo ? 'spin .8s linear infinite' : 'none' }} />
      <div style={{ position: 'absolute', inset: 14, borderRadius: '50%', background: '#2EE6A8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#14112B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z" /><path d="M12 11v6" /><path d="M9.5 13.5L12 11l2.5 2.5" />
        </svg>
      </div>
    </div>
  )
}

export default function CopiasDrive(): JSX.Element {
  const { estado, progreso, recargar } = useDrive()
  const [copias, setCopias] = useState<CopiaDrive[]>([])
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [conectando, setConectando] = useState(false)
  const [restaurar, setRestaurar] = useState<CopiaDrive | null>(null)

  const cargarCopias = async (): Promise<void> => {
    try { setCopias(await pedir(zey.drive.copias())) } catch { setCopias([]) }
  }
  useEffect(() => { cargarCopias() }, [estado?.ultima, estado?.correo])

  if (!estado) return <section className="tarjeta aparece">Cargando…</section>

  if (!estado.configurado) {
    return (
      <section className="tarjeta aparece" style={{ padding: 24, gap: 10 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Copias en Google Drive</h2>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>
          Esta copia de Zey todavía no trae la conexión con Google. Quien instala Zey debe crear la app de Google y poner sus datos
          al compilar (lo explica el archivo LEEME del proyecto). Mientras tanto, todo se guarda en este computador.
        </p>
      </section>
    )
  }

  const conectar = async (): Promise<void> => {
    setConectando(true)
    setAviso({ ok: true, texto: 'Se abrió el navegador: entra con la cuenta de Google de la empresa y acepta.' })
    try {
      const correo = await pedir(zey.drive.conectar())
      setAviso({ ok: true, texto: `Conectado con ${correo}.` })
      await recargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) } finally { setConectando(false) }
  }

  const copiar = async (): Promise<void> => {
    setAviso(null)
    try {
      setCopias(await pedir(zey.drive.copiar()))
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
    await recargar()
  }

  const opcion = async (clave: 'drive_frecuencia' | 'drive_contenido' | 'drive_retencion' | 'informe_lunes', valor: string): Promise<void> => {
    try { await pedir(zey.drive.opcion(clave, valor)); await recargar() } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  // Las copias incluyen todas las empresas de este computador: solo quien administra todas las maneja.
  if (estado.administrable === false) {
    return (
      <section className="tarjeta aparece" style={{ padding: 24, gap: 10 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Copias en Google Drive</h2>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>
          Las copias guardan todas las empresas de este computador, así que solo las maneja quien administra todas.
          {estado.correo ? ` Están conectadas a ${estado.correo}` : ' Todavía no están conectadas'}
          {estado.ultima ? ` y la última se hizo ${cuandoCopia(deTextoSqlite(estado.ultima), new Date()).toLowerCase()}.` : '.'}
        </p>
      </section>
    )
  }

  if (!estado.correo) {
    return (
      <section className="tarjeta aparece" style={{ padding: 24, gap: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          <IconoNube subiendo={conectando} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Conecta Google Drive</h2>
            <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>
              Las copias se guardan en la cuenta de Google de tu empresa, en la carpeta {estado.carpeta}, e incluyen todas las empresas de este computador. Zey solo puede ver los archivos que ella misma crea.
            </div>
          </div>
          <button type="button" onClick={conectar} disabled={conectando}
            style={{ height: 54, padding: '0 24px', borderRadius: 18, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 15, cursor: 'pointer', boxShadow: '0 12px 28px rgba(46,230,168,.35)' }}>
            {conectando ? 'Esperando a Google…' : 'Conectar con Google'}
          </button>
        </div>
        {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 700, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}
      </section>
    )
  }

  const porcentaje = estado.enCurso ? progreso?.porcentaje ?? 5 : 100
  const ultima = estado.ultima ? cuandoCopia(deTextoSqlite(estado.ultima), new Date()) : null
  const texto = estado.enCurso ? progreso?.texto ?? 'Preparando la copia…'
    : estado.ultimoError ? estado.ultimoError
      : progreso?.porcentaje === 100 ? progreso.texto
        : ultima ? `Todo al día. Última copia: ${ultima.charAt(0).toLowerCase()}${ultima.slice(1)}.` : 'Todavía no hay copias. Haz la primera.'

  return (
    <section className="tarjeta aparece" style={{ padding: 24, gap: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <IconoNube subiendo={estado.enCurso} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Google Drive conectado</h2>
          <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>Cuenta: {estado.correo} · Carpeta: {estado.carpeta}</div>
        </div>
        <button type="button" onClick={copiar} disabled={estado.enCurso}
          style={{ height: 54, padding: '0 24px', borderRadius: 18, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 15, cursor: estado.enCurso ? 'progress' : 'pointer', boxShadow: '0 12px 28px rgba(46,230,168,.35)' }}>
          {estado.enCurso ? `Subiendo… ${porcentaje}%` : 'Hacer copia ahora'}
        </button>
      </div>
      <div role="progressbar" aria-label="Progreso de la copia" aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}
        style={{ height: 14, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${porcentaje}%`, background: estado.ultimoError && !estado.enCurso ? '#FF6B6B' : '#2EE6A8', boxShadow: '0 0 16px #2EE6A8', borderRadius: 999, transition: 'width .5s cubic-bezier(.2,.8,.2,1)' }} />
      </div>
      <div aria-live="polite" style={{ fontSize: 14, fontWeight: 700, color: estado.ultimoError && !estado.enCurso ? 'var(--badt)' : 'var(--okt)' }}>{texto}</div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <label className="etiqueta-campo">Frecuencia de copia
          <Lista value={estado.frecuencia} onChange={(e) => opcion('drive_frecuencia', e.target.value)} style={SELECT}>
            {FRECUENCIAS.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </Lista>
        </label>
        <label className="etiqueta-campo">Qué se sube
          <Lista value={estado.contenido} onChange={(e) => opcion('drive_contenido', e.target.value)} style={SELECT}>
            {CONTENIDOS.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </Lista>
        </label>
        <label className="etiqueta-campo">Guardar copias de
          <Lista value={estado.retencion} onChange={(e) => opcion('drive_retencion', e.target.value)} style={SELECT}>
            {RETENCIONES.map((f) => <option key={f.valor} value={f.valor}>{f.nombre}</option>)}
          </Lista>
        </label>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
        <input type="checkbox" checked={estado.informeLunes} onChange={() => opcion('informe_lunes', estado.informeLunes ? '0' : '1')} style={{ width: 20, height: 20, accentColor: '#2EE6A8' }} />
        Enviar el informe de ventas de la semana a Drive cada lunes
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, background: 'rgba(var(--ov),.05)' }}>
        <p style={{ flex: '1 1 300px', margin: 0, fontSize: 14 }}>
          <strong>Excel del mes.</strong> {estado.contenido === 'base'
            ? 'Está apagado porque elegiste subir solo la base de datos.'
            : <>Cada día Zey actualiza <strong>Zey_AAAA-MM.xlsx</strong> (Ventas, Compras, Inventario y Utilidad) en {estado.carpeta} / Año / Mes. Es un solo archivo por mes: se reemplaza, nunca se duplica.</>}
        </p>
        {estado.contenido !== 'base' && (
          <button type="button" className="boton boton-borde" disabled={estado.enCurso}
            onClick={async () => { setAviso(null); try { await pedir(zey.drive.excelMes()); setAviso({ ok: true, texto: 'Excel del mes actualizado en Drive.' }) } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) } await recargar() }}>
            Actualizar ahora
          </button>
        )}
      </div>
      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 700, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}

      <h3 style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 800 }}>Copias recientes</h3>
      {copias.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Aún no hay copias en Drive.</p>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {copias.map((c, i) => (
          <li key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 16, background: 'rgba(var(--ov),.05)', animation: 'rise .4s both', animationDelay: cascada(i, 70) }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: '50%', background: c.tipo === 'base' ? '#2EE6A8' : '#4CC9F0', flex: 'none' }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600, fontSize: 14 }}>{cuandoCopia(deTextoSqlite(c.fecha), new Date())}</span>
              <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{c.tipo === 'base' ? 'Base de datos' : 'Informe'} · {c.nombre}</span>
            </span>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>{tamanoTexto(c.tamano)}</span>
            {c.tipo === 'base' && (
              <button type="button" onClick={() => setRestaurar(c)} disabled={estado.enCurso}
                style={{ height: 40, padding: '0 14px', borderRadius: 12, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>Restaurar</button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" onClick={async () => { await pedir(zey.drive.desconectar()); setAviso({ ok: true, texto: 'Se desconectó la cuenta de Google. Las copias siguen en Drive.' }); await recargar() }}
        style={{ alignSelf: 'flex-start', height: 38, padding: '0 14px', borderRadius: 12, border: 0, background: 'transparent', color: 'var(--muted)', fontWeight: 700, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>
        Desconectar la cuenta de Google
      </button>

      <Dialogo abierto={!!restaurar} titulo="Restaurar copia" onCerrar={() => setRestaurar(null)} estiloPanel={{ maxWidth: 480 }}>
        {restaurar && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>¿Restaurar esta copia?</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>
              Zey volverá a como estaba el <strong>{cuandoCopia(deTextoSqlite(restaurar.fecha), new Date()).toLowerCase()}</strong>.
              Lo que se haya vendido o cambiado después de esa hora no estará en la copia.
            </p>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
              Antes de restaurar, Zey guarda la base actual en este computador por si necesitas volver atrás. Luego se reinicia.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setRestaurar(null)} autoFocus style={{ flex: 1, height: 48, borderRadius: 14, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Cancelar</button>
              <button type="button" onClick={async () => {
                const c = restaurar
                setRestaurar(null)
                try { await pedir(zey.drive.restaurar(c.id)) } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
              }} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#FF6B6B', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Sí, restaurar</button>
            </div>
          </div>
        )}
      </Dialogo>
    </section>
  )
}
