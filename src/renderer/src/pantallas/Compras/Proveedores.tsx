// Compras · pestaña Proveedores (Compras.dc.html): tarjetas de proveedores, pedido sugerido, orden de compra en PDF
// y órdenes en curso (Pedida → En camino → Recibida; al recibir se crea un borrador de factura, y la mercancía
// entra al inventario cuando se confirma esa factura).
import { useCallback, useEffect, useState } from 'react'
import type { OrdenCompra, Proveedor, SugerenciaPedido } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { avanceOrden, costoOrden, enlaceWhatsApp } from '@compartido/reglas/compras'
import { mensajeDe, pedir, zey } from '@/api'
import { cascada } from '@/utilidades'
import { useDrive } from '@/estado/drive'
import DialogoProveedor from './DialogoProveedor'

const COLORES = ['#F15BB5', '#FFB627', '#9B5DE5', '#2EE6A8', '#4CC9F0', '#FF6B6B']
const COLOR_ESTADO: Record<OrdenCompra['estado'], string> = { 'Pedida': '#FFB627', 'En camino': '#4CC9F0', 'Recibida': '#2EE6A8' }
const SIGUIENTE: Record<OrdenCompra['estado'], string> = { 'Pedida': 'Marcar en camino', 'En camino': 'Recibir y crear factura', 'Recibida': '' }

/** null = productos sin proveedor asignado */
type Eleccion = number | null

interface Props {
  /** Al recibir una orden se crea un borrador de factura: la pantalla salta a Facturas para completarlo. */
  onFacturaCreada: (id: number) => void
}

export default function Proveedores({ onFacturaCreada }: Props): JSX.Element {
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [eleccion, setEleccion] = useState<Eleccion | undefined>(undefined)
  const [sugerido, setSugerido] = useState<SugerenciaPedido[]>([])
  const [sinProveedor, setSinProveedor] = useState(0)
  const [quitados, setQuitados] = useState<Set<number>>(new Set())
  const [ordenes, setOrdenes] = useState<OrdenCompra[]>([])
  const [creada, setCreada] = useState<OrdenCompra | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [dialogo, setDialogo] = useState<{ abierto: boolean; proveedor: Proveedor | null }>({ abierto: false, proveedor: null })
  const drive = useDrive()
  const driveListo = !!drive.estado?.configurado && !!drive.estado.correo

  const cargar = useCallback(async () => {
    const [p, o, sin] = await Promise.all([pedir(zey.proveedores.listar()), pedir(zey.compras.ordenes()), pedir(zey.compras.sugerido(null))])
    setProveedores(p)
    setOrdenes(o)
    setSinProveedor(sin.length)
    setEleccion((e) => (e === undefined ? p[0]?.id ?? null : e))
  }, [])

  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])

  useEffect(() => {
    if (eleccion === undefined) return
    setQuitados(new Set())
    pedir(zey.compras.sugerido(eleccion)).then(setSugerido).catch((e) => setAviso({ ok: false, texto: mensajeDe(e) }))
  }, [eleccion])

  const actual = proveedores.find((p) => p.id === eleccion) ?? null
  const marcados = sugerido.filter((s) => !quitados.has(s.productoId))
  const total = costoOrden(marcados)

  const generar = async (): Promise<void> => {
    if (!actual) return
    try {
      const o = await pedir(zey.compras.crearOrden(actual.id, marcados.map((s) => ({ productoId: s.productoId, cantidad: s.cantidad }))))
      setCreada(o)
      setAviso(null)
      await cargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const guardarPdf = async (o: OrdenCompra): Promise<void> => {
    try {
      const ruta = await pedir(zey.compras.pdf(o.id))
      if (ruta) setAviso({ ok: true, texto: `PDF guardado: ${ruta.split(/[\\/]/).pop()}` })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const avanzar = async (o: OrdenCompra): Promise<void> => {
    try {
      const n = await pedir(zey.compras.avanzar(o.id))
      if (n.estado === 'Recibida' && n.facturaId) { onFacturaCreada(n.facturaId); return }
      setAviso({ ok: true, texto: n.estado === 'Recibida' ? `${n.codigo} recibida.` : `${n.codigo} va en camino.` })
      await cargar()
      setQuitados(new Set())
      if (eleccion !== undefined) setSugerido(await pedir(zey.compras.sugerido(eleccion)))
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const subirOrden = async (o: OrdenCompra): Promise<void> => {
    try {
      await pedir(zey.drive.subirOrden(o.id))
      setAviso({ ok: true, texto: `${o.codigo} quedó guardada en Drive.` })
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const whatsapp = (o: OrdenCompra): string | null => enlaceWhatsApp(o.telefono,
    `Hola, ${o.proveedor}. Te envío la orden de compra ${o.codigo}:\n${o.lineas.map((l) => `• ${l.cantidad} × ${l.nombre}`).join('\n')}\nTotal estimado: ${formatoPesos(o.total)}.\nGracias.`)

  return (
    <div className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: 15 }}>Zey te sugiere qué pedir según lo que se está acabando. Al recibir un pedido, se crea su factura.</p>
        <button type="button" className="boton boton-borde" onClick={() => setDialogo({ abierto: true, proveedor: null })}>+ Nuevo proveedor</button>
      </div>

      <section aria-label="Proveedores" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: 14 }}>
        {proveedores.map((p, i) => {
          const on = p.id === eleccion
          return (
            <button key={p.id} type="button" className="lift" aria-pressed={on} onClick={() => { setEleccion(p.id); setCreada(null) }}
              style={{ textAlign: 'left', cursor: 'pointer', color: '#14112B', border: `3px solid ${on ? '#FFB627' : 'transparent'}`, background: COLORES[i % COLORES.length], borderRadius: 22, padding: 18, display: 'flex', flexDirection: 'column', gap: 10, animation: 'rise .6s both', animationDelay: cascada(i, 90) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span aria-hidden="true" className="grotesca" style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--bg)', color: 'var(--text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{p.nombre.trim()[0]?.toUpperCase()}</span>
                <span style={{ padding: '5px 10px', borderRadius: 999, background: 'rgba(20,17,43,.12)', fontSize: 12, fontWeight: 800 }}>
                  {p.diasEntrega ? `Entrega ${p.diasEntrega} ${p.diasEntrega === 1 ? 'día' : 'días'}` : 'Entrega a convenir'}
                </span>
              </div>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{p.nombre}</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{p.contacto || 'Sin descripción'}</div>
            </button>
          )
        })}
        {sinProveedor > 0 && (
          <button type="button" className="lift" aria-pressed={eleccion === null} onClick={() => { setEleccion(null); setCreada(null) }}
            style={{ textAlign: 'left', cursor: 'pointer', color: 'var(--text)', border: `2px dashed ${eleccion === null ? '#FFB627' : 'rgba(var(--ov),.25)'}`, background: 'var(--card)', borderRadius: 22, padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span aria-hidden="true" className="grotesca" style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(var(--ov),.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>?</span>
            <div style={{ fontWeight: 800, fontSize: 17 }}>Sin proveedor</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>{sinProveedor} {sinProveedor === 1 ? 'producto necesita' : 'productos necesitan'} reposición</div>
          </button>
        )}
        {proveedores.length === 0 && sinProveedor === 0 && (
          <div className="tarjeta" style={{ gridColumn: '1/-1', color: 'var(--muted)' }}>Agrega tu primer proveedor para ver el pedido sugerido.</div>
        )}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <section className="tarjeta" style={{ flex: '999 1 560px', minWidth: 0, padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>Pedido sugerido{actual ? ` para ${actual.nombre}` : eleccion === null ? ' sin proveedor' : ''}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--warnt)', fontWeight: 700 }}>
                <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: '50%', background: '#FFB627' }} />Calculado con el stock mínimo
              </span>
              {actual && <button type="button" className="boton boton-borde" style={{ height: 36, fontSize: 12 }} onClick={() => setDialogo({ abierto: true, proveedor: actual })}>Editar proveedor</button>}
            </div>
          </div>
          {sugerido.length === 0 && (
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Nada que pedir: todo lo de {actual ? 'este proveedor' : 'esta lista'} está sobre el mínimo.</p>
          )}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sugerido.map((s, i) => {
              const on = !quitados.has(s.productoId)
              return (
                <li key={s.productoId} style={{ animation: 'rise .45s both', animationDelay: cascada(i, 80) }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 16, background: on ? 'rgba(46,230,168,.10)' : 'rgba(var(--ov),.04)', cursor: 'pointer', transition: 'background .25s' }}>
                    <input type="checkbox" checked={on} style={{ width: 22, height: 22, accentColor: '#2EE6A8' }}
                      onChange={() => setQuitados((q) => { const n = new Set(q); if (on) n.add(s.productoId); else n.delete(s.productoId); return n })} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>{s.nombre}</span>
                      <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>Tienes {s.existencias} · mínimo {s.stockMinimo}</span>
                    </span>
                    <span className="numeros" style={{ fontWeight: 800, fontSize: 15, color: 'var(--okt)' }}>+{s.cantidad} und</span>
                    <span className="numeros" style={{ minWidth: 100, textAlign: 'right', fontWeight: 800 }}>{formatoPesos(s.cantidad * s.costo)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid rgba(var(--ov),.1)' }}>
            <div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>Costo estimado del pedido</div>
              <div className="grotesca numeros" style={{ fontSize: 36 }}>{formatoPesos(total)}</div>
            </div>
            <button type="button" onClick={generar} disabled={!actual || marcados.length === 0}
              title={!actual ? 'Asigna un proveedor a estos productos en Productos para poder pedirlos' : undefined}
              style={{ height: 56, padding: '0 26px', borderRadius: 18, border: 0, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 16, cursor: 'pointer', boxShadow: '0 12px 28px rgba(46,230,168,.35)', opacity: !actual || marcados.length === 0 ? 0.5 : 1 }}>
              Generar orden de compra
            </button>
          </div>
          {eleccion === null && <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>Para pedir estos productos, asígnales un proveedor en Productos → Editar.</p>}
          {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}
        </section>

        <aside style={{ flex: '1 1 320px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {creada && (
            <section className="panel-lateral aparece" style={{ padding: 20, gap: 12, boxShadow: 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: '50%', background: '#2EE6A8', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#14112B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" style={{ strokeDasharray: 40, animation: 'ok .6s .1s ease-out both' }} /></svg>
                </span>
                <div className="grotesca" style={{ fontSize: 22 }}>Orden {creada.codigo} creada</div>
              </div>
              <div style={{ fontSize: 14, color: 'var(--muted)' }}>{creada.lineas.length} {creada.lineas.length === 1 ? 'producto' : 'productos'} · {formatoPesos(creada.total)} para {creada.proveedor}.</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => guardarPdf(creada)} style={{ flex: 1, height: 46, borderRadius: 12, border: 0, background: 'var(--accent)', color: '#FFFFFF', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>Guardar PDF</button>
                {whatsapp(creada)
                  ? <a href={whatsapp(creada)!} target="_blank" rel="noreferrer" style={{ flex: 1, height: 46, borderRadius: 12, background: '#2EE6A8', color: '#14112B', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 10px', textDecoration: 'none' }}>Enviar por WhatsApp</a>
                  : <button type="button" disabled title="Agrega el teléfono del proveedor para enviarle la orden" style={{ flex: 1, height: 46, borderRadius: 12, border: '2px solid rgba(var(--ov),.16)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 14, opacity: 0.55 }}>WhatsApp (sin teléfono)</button>}
              </div>
              <button type="button" onClick={() => subirOrden(creada)} disabled={!driveListo}
                title={driveListo ? 'Guardar el PDF de la orden en la carpeta de la empresa en Drive' : 'Conecta Google Drive en Ajustes · Copias en Drive'}
                style={{ height: 42, borderRadius: 12, border: '2px solid rgba(var(--ov),.16)', background: 'transparent', color: 'var(--text)', fontWeight: 800, fontSize: 13, cursor: 'pointer', opacity: driveListo ? 1 : 0.55 }}>
                Guardar en Drive
              </button>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>WhatsApp se abre con el mensaje listo; tú decides si lo envías.</p>
            </section>
          )}
          <section className="tarjeta" style={{ padding: 20 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>Órdenes en curso</h2>
            {ordenes.length === 0 && <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14 }}>Todavía no hay órdenes.</p>}
            {ordenes.map((o, i) => {
              const c = COLOR_ESTADO[o.estado]
              return (
                <div key={o.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, animation: 'rise .5s both', animationDelay: cascada(i, 120) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 14 }}>
                    <strong>{o.codigo} · {o.proveedor}</strong>
                    <span style={{ color: c, fontWeight: 800 }}>{o.estado}</span>
                  </div>
                  <div aria-hidden="true" style={{ height: 8, borderRadius: 999, background: 'rgba(var(--ov),.08)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${avanceOrden(o.estado)}%`, background: c, boxShadow: `0 0 12px ${c}`, transition: 'width .8s' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}><span>Pedida</span><span>En camino</span><span>Recibida</span></div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {SIGUIENTE[o.estado] && (
                      <button type="button" onClick={() => avanzar(o)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 0, background: 'rgba(var(--ov),.1)', color: 'var(--text)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                        {SIGUIENTE[o.estado]}
                      </button>
                    )}
                    <button type="button" onClick={() => guardarPdf(o)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 0, background: 'rgba(var(--ov),.1)', color: 'var(--text)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>PDF</button>
                    {o.facturaId && (
                      <button type="button" onClick={() => onFacturaCreada(o.facturaId!)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 0, background: 'rgba(46,230,168,.18)', color: 'var(--okt)', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>Ver factura</button>
                    )}
                    <span className="numeros" style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 700, alignSelf: 'center' }}>{formatoPesos(o.total)}</span>
                  </div>
                </div>
              )
            })}
          </section>
        </aside>
      </div>

      <DialogoProveedor
        abierto={dialogo.abierto}
        proveedor={dialogo.proveedor}
        onCerrar={() => setDialogo({ abierto: false, proveedor: null })}
        onGuardado={async (p) => { setDialogo({ abierto: false, proveedor: null }); await cargar(); setEleccion(p.id) }}
      />
    </div>
  )
}
