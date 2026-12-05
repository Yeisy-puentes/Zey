// Compras · pestaña Facturas: lista con filtros (fecha, proveedor, estado) y detalle de la factura elegida.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { EstadoFactura, FacturaCompra, Producto, Proveedor, ResumenFactura } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import { cascada, formatoFecha } from '@/utilidades'
import Lista from '@/componentes/comunes/Lista'
import { EVENTO_PRODUCTO_GUARDADO } from '@/estado/productoRapido'
import FormularioFactura from './FormularioFactura'
import { DialogoAnular, DialogoConfirmar } from './DialogosFactura'

const ESTADO: Record<EstadoFactura, { nombre: string; color: string }> = {
  borrador: { nombre: 'Borrador', color: '#FFB627' },
  confirmada: { nombre: 'Confirmada', color: '#2EE6A8' },
  anulada: { nombre: 'Anulada', color: '#FF6B6B' }
}
const FILTROS: [EstadoFactura | 'todas', string][] = [['todas', 'Todas'], ['borrador', 'Borradores'], ['confirmada', 'Confirmadas'], ['anulada', 'Anuladas']]

/** 2026-12-01 → "1 dic 2026" */
const fechaCorta = (f: string): string => new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

interface Props {
  /** Factura que hay que mostrar al entrar (por ejemplo, la creada al recibir una orden). */
  abrir: number | null
  /** Abre el formulario de factura nueva (lo pide el botón del encabezado de Compras). */
  nueva: number
}

export default function Facturas({ abrir, nueva }: Props): JSX.Element {
  const [facturas, setFacturas] = useState<ResumenFactura[]>([])
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [ivaNoDesc, setIvaNoDesc] = useState(false)
  const [estado, setEstado] = useState<EstadoFactura | 'todas'>('todas')
  const [proveedor, setProveedor] = useState('todos')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [elegida, setElegida] = useState<FacturaCompra | null>(null)
  const [editor, setEditor] = useState<{ abierto: boolean; factura: FacturaCompra | null }>({ abierto: false, factura: null })
  const [confirmar, setConfirmar] = useState<FacturaCompra | null>(null)
  const [anular, setAnular] = useState<FacturaCompra | null>(null)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)

  const cargarListas = useCallback(async () => {
    const [p, pr, iva] = await Promise.all([pedir(zey.proveedores.listar()), pedir(zey.productos.listar('todos')), pedir(zey.facturas.ivaNoDescontable())])
    setProveedores(p); setProductos(pr); setIvaNoDesc(iva)
  }, [])

  const cargar = useCallback(async () => {
    setFacturas(await pedir(zey.facturas.listar({
      desde: desde || undefined, hasta: hasta || undefined,
      proveedorId: proveedor === 'todos' ? null : Number(proveedor), estado: estado === 'todas' ? null : estado
    })))
  }, [desde, hasta, proveedor, estado])

  useEffect(() => { cargarListas().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargarListas])
  useEffect(() => { cargar().catch((e) => setAviso({ ok: false, texto: mensajeDe(e) })) }, [cargar])
  useEffect(() => {
    const recargar = (): void => { pedir(zey.productos.listar('todos')).then(setProductos).catch(() => undefined) }
    window.addEventListener(EVENTO_PRODUCTO_GUARDADO, recargar)
    return () => window.removeEventListener(EVENTO_PRODUCTO_GUARDADO, recargar)
  }, [])

  const ver = useCallback(async (id: number) => {
    setConfirmarBorrar(false)
    try { setElegida(await pedir(zey.facturas.obtener(id))) } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }, [])

  useEffect(() => { if (abrir) { ver(abrir); setAviso({ ok: true, texto: 'Orden recibida: completa el número, el flete y el IVA de la factura y confírmala para sumar al inventario.' }) } }, [abrir, ver])
  useEffect(() => { if (nueva) setEditor({ abierto: true, factura: null }) }, [nueva])
  // Sin elegida, se muestra la primera de la lista.
  useEffect(() => { if (!elegida && facturas[0]) ver(facturas[0].id) }, [facturas, elegida, ver])

  const totales = useMemo(() => {
    const conf = facturas.filter((f) => f.estado === 'confirmada')
    return { total: conf.reduce((a, f) => a + f.total, 0), iva: conf.reduce((a, f) => a + f.iva, 0), n: conf.length }
  }, [facturas])

  const despuesDeGuardar = async (f: FacturaCompra, confirmarYa: boolean): Promise<void> => {
    setEditor({ abierto: false, factura: null })
    setElegida(f)
    await cargar()
    if (confirmarYa) setConfirmar(f)
    else setAviso({ ok: true, texto: `Borrador guardado. El inventario no cambia hasta confirmar.` })
  }

  const borrar = async (f: FacturaCompra): Promise<void> => {
    try {
      await pedir(zey.facturas.borrar(f.id))
      setElegida(null)
      setAviso({ ok: true, texto: 'Borrador eliminado.' })
      await cargar()
    } catch (e) { setAviso({ ok: false, texto: mensajeDe(e) }) }
  }

  const caja = { background: 'rgba(var(--ov),.07)', borderRadius: 14, padding: 10 }

  return (
    <div className="aparece" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <div role="group" aria-label="Filtrar por estado" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {FILTROS.map(([v, n]) => (
            <button key={v} type="button" className="chip" aria-pressed={estado === v} style={{ ['--chip' as string]: v === 'todas' ? '#9B5DE5' : ESTADO[v].color }} onClick={() => setEstado(v)}>{n}</button>
          ))}
        </div>
        <label className="etiqueta-campo" style={{ minWidth: 200 }}>Proveedor
          <Lista className="campo" value={proveedor} onChange={(e) => setProveedor(e.target.value)} style={{ height: 44 }}>
            <option value="todos">Todos los proveedores</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </Lista>
        </label>
        <label className="etiqueta-campo">Desde<input className="campo" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} style={{ height: 44 }} /></label>
        <label className="etiqueta-campo">Hasta<input className="campo" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} style={{ height: 44 }} /></label>
        <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{totales.n} confirmadas · IVA {formatoPesos(totales.iva)}</div>
          <div className="grotesca numeros" style={{ fontSize: 26 }}>{formatoPesos(totales.total)}</div>
        </div>
      </div>

      {aviso && <div role={aviso.ok ? 'status' : 'alert'} style={{ fontSize: 14, fontWeight: 800, color: aviso.ok ? 'var(--okt)' : 'var(--badt)' }}>{aviso.texto}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-start' }}>
        <ul aria-label="Facturas de compra" style={{ flex: '999 1 480px', minWidth: 0, listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {facturas.length === 0 && (
            <li style={{ padding: 30, textAlign: 'center', color: 'var(--muted)', border: '2px dashed rgba(var(--ov),.2)', borderRadius: 18, fontWeight: 600 }}>
              No hay facturas con ese filtro. Registra una con “+ Nueva factura”.
            </li>
          )}
          {facturas.map((f, i) => {
            const on = f.id === elegida?.id
            const e = ESTADO[f.estado]
            return (
              <li key={f.id} style={{ animation: 'rise .45s both', animationDelay: cascada(i, 40) }}>
                <button type="button" className="lift" aria-pressed={on} onClick={() => ver(f.id)}
                  style={{ width: '100%', display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr) auto auto', alignItems: 'center', gap: 14, padding: '14px 16px',
                    borderRadius: 18, border: `2px solid ${on ? e.color : 'transparent'}`, background: 'var(--card)', color: 'var(--text)', textAlign: 'left', cursor: 'pointer',
                    opacity: f.estado === 'anulada' ? 0.65 : 1 }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>{f.proveedor}</span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>{f.numero ? `Factura ${f.numero}` : 'Sin número'} · {f.lineas} {f.lineas === 1 ? 'producto' : 'productos'}</span>
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--muted)' }}>{fechaCorta(f.fecha)}</span>
                  <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 800, background: e.color, color: '#14112B' }}>{e.nombre}</span>
                  <span className="numeros" style={{ fontWeight: 800, minWidth: 110, textAlign: 'right', textDecoration: f.estado === 'anulada' ? 'line-through' : 'none' }}>{formatoPesos(f.total)}</span>
                </button>
              </li>
            )
          })}
        </ul>

        {elegida && (
          <aside aria-label="Detalle de la factura" className="panel-lateral" style={{ flex: '1 1 360px', minWidth: 0, maxWidth: 480, position: 'sticky', top: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <h2 className="titulo-seccion">{elegida.numero ? `Factura ${elegida.numero}` : 'Factura sin número'}</h2>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>{elegida.proveedor} · {fechaCorta(elegida.fecha)}</div>
              </div>
              <span style={{ padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, background: ESTADO[elegida.estado].color, color: '#14112B', flex: 'none' }}>{ESTADO[elegida.estado].nombre}</span>
            </div>

            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {elegida.lineas.map((l, i) => (
                <li key={i} style={{ ...caja, display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13 }}>
                  <span style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block' }}>{l.producto}</strong>
                    <span style={{ color: 'var(--muted)' }}>{l.cantidad} {l.unidad} · {formatoPesos(l.subtotal)}{l.parteCostos ? ` + flete ${formatoPesos(l.parteCostos)}` : ''}</span>
                    {l.costoNuevo !== null && l.costoAnterior !== null && (
                      <span style={{ display: 'block', color: 'var(--muted)' }}>Costo promedio {formatoPesos(l.costoAnterior)} → {formatoPesos(l.costoNuevo)}</span>
                    )}
                  </span>
                  <span className="numeros" style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 800 }}>
                    {formatoPesos(l.costoUnitario)}<span style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>costo real /{l.unidad}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8, fontSize: 13 }}>
              <div style={caja}><div style={{ color: 'var(--muted)', fontSize: 12 }}>Flete + otros</div><strong className="numeros">{formatoPesos(elegida.flete + elegida.otrosCostos)}</strong>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>repartido por {elegida.reparto === 'valor' ? 'valor' : 'cantidad'}</div></div>
              <div style={caja}><div style={{ color: 'var(--muted)', fontSize: 12 }}>IVA</div><strong className="numeros">{formatoPesos(elegida.iva)}</strong>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>{elegida.estado === 'confirmada' && elegida.ivaNoDescontable ? 'sumado al costo' : 'aparte, no sube el costo'}</div></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ color: 'var(--muted)' }}>Total</span><span className="grotesca numeros" style={{ fontSize: 30 }}>{formatoPesos(elegida.total)}</span>
            </div>
            {elegida.observaciones && <p style={{ margin: 0, fontSize: 13 }}>“{elegida.observaciones}”</p>}

            <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {elegida.creadaPor && <span>Registrada por {elegida.creadaPor}</span>}
              {elegida.confirmadaEn && <span>Confirmada por {elegida.confirmadaPor} · {formatoFecha(elegida.confirmadaEn)}</span>}
              {elegida.anuladaEn && <span style={{ color: 'var(--badt)', fontWeight: 700 }}>Anulada por {elegida.anuladaPor} · {formatoFecha(elegida.anuladaEn)} · {elegida.motivoAnulacion}</span>}
            </div>

            {elegida.estado === 'borrador' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="button" className="boton boton-menta" onClick={() => setConfirmar(elegida)} disabled={!elegida.numero}
                  title={elegida.numero ? undefined : 'Edita la factura y escribe su número para poder confirmarla'}>
                  Confirmar y sumar al inventario
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="boton boton-borde" style={{ flex: 1 }} onClick={() => setEditor({ abierto: true, factura: elegida })}>Editar</button>
                  <button type="button" className="boton boton-borde" style={{ flex: 1, color: 'var(--badt)' }} onClick={() => setConfirmarBorrar(true)}>Borrar borrador</button>
                </div>
                {confirmarBorrar && (
                  <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 13, fontWeight: 700, animation: 'pop .25s both' }}>
                    <span style={{ flex: '1 1 160px' }}>¿Borrar este borrador? No se puede deshacer (el inventario no cambia).</span>
                    <button type="button" onClick={() => borrar(elegida)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: 0, background: '#FF6B6B', color: '#14112B', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Sí, borrar</button>
                    <button type="button" onClick={() => setConfirmarBorrar(false)} style={{ height: 34, padding: '0 12px', borderRadius: 10, border: '1px solid rgba(var(--ov),.2)', background: 'transparent', color: 'var(--text)', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>No</button>
                  </div>
                )}
              </div>
            )}
            {elegida.estado === 'confirmada' && (
              <button type="button" className="boton boton-borde" style={{ color: 'var(--badt)' }} onClick={() => setAnular(elegida)}>Anular factura</button>
            )}
          </aside>
        )}
      </div>

      <FormularioFactura
        abierto={editor.abierto}
        factura={editor.factura}
        proveedores={proveedores}
        productos={productos}
        ivaNoDescontable={ivaNoDesc}
        onCerrar={() => setEditor({ abierto: false, factura: null })}
        onGuardada={despuesDeGuardar}
        onProductoCreado={(p) => setProductos((l) => (l.some((x) => x.id === p.id) ? l : [...l, p]))}
      />
      <DialogoConfirmar
        factura={confirmar}
        onCerrar={() => setConfirmar(null)}
        onConfirmada={async (f) => {
          setConfirmar(null); setElegida(f)
          setAviso({ ok: true, texto: `Factura ${f.numero} confirmada: ${f.lineas.length} ${f.lineas.length === 1 ? 'producto entró' : 'productos entraron'} al inventario con su costo real.` })
          await Promise.all([cargar(), cargarListas()])
        }}
      />
      <DialogoAnular
        factura={anular}
        onCerrar={() => setAnular(null)}
        onAnulada={async (f) => {
          setAnular(null); setElegida(f)
          setAviso({ ok: true, texto: `Factura ${f.numero} anulada: el stock y el costo volvieron a como estaban.` })
          await Promise.all([cargar(), cargarListas()])
        }}
      />
    </div>
  )
}
