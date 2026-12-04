// Diálogos de la factura: confirmar (muestra el costo nuevo y el precio sugerido de cada producto) y anular.
import { useEffect, useState } from 'react'
import type { FacturaCompra, VistaPreviaFactura } from '@compartido/tipos'
import { formatoMiles, formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'

const dinero = (v: string): string => { const d = v.replace(/\D/g, ''); return d ? formatoMiles(parseInt(d, 10)) : '' }

export function DialogoConfirmar({ factura, onCerrar, onConfirmada }: { factura: FacturaCompra | null; onCerrar: () => void; onConfirmada: (f: FacturaCompra) => void }): JSX.Element | null {
  const [vista, setVista] = useState<VistaPreviaFactura | null>(null)
  // Precio elegido por producto (texto con miles); vacío = no cambiar el precio.
  const [precios, setPrecios] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!factura) return
    setVista(null); setError('')
    pedir(zey.facturas.vistaPrevia(factura.id)).then((v) => {
      setVista(v)
      // Por defecto se conserva el precio actual: el sugerido se aplica solo si la persona lo elige (o si el producto no tenía precio).
      setPrecios(Object.fromEntries(v.lineas.filter((l) => l.seVende).map((l) => [l.productoId, formatoMiles(l.precioActual || l.precioSugerido)])))
    }).catch((e) => setError(mensajeDe(e)))
  }, [factura])

  if (!factura) return null
  // Una fila por producto (si un producto viene en dos líneas, cuenta la última: así queda el costo final).
  const porProducto = vista ? [...new Map(vista.lineas.map((l) => [l.productoId, l])).values()] : []

  const confirmar = async (): Promise<void> => {
    const lista = porProducto.filter((l) => l.seVende && precios[l.productoId]).map((l) => ({ productoId: l.productoId, precio: leerEntero(precios[l.productoId]) }))
    if (lista.some((p) => p.precio <= 0)) { setError('Los precios de venta deben ser mayores que cero.'); return }
    setEnviando(true)
    try { onConfirmada(await pedir(zey.facturas.confirmar(factura.id, lista))) } catch (e) { setError(mensajeDe(e)) } finally { setEnviando(false) }
  }

  const celda = { padding: '8px 6px', borderTop: '1px solid rgba(var(--ov),.08)', verticalAlign: 'middle' as const }
  return (
    <Dialogo abierto titulo={`Confirmar factura ${factura.numero}`} onCerrar={onCerrar} estiloPanel={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>Confirmar factura {factura.numero}</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--muted)', fontSize: 14 }}>
            {factura.proveedor} · {formatoPesos(factura.total)}. Al confirmar, el stock se suma una sola vez y el costo se actualiza con promedio ponderado.
          </p>
        </div>
        {!vista && !error && <p style={{ margin: 0, color: 'var(--muted)' }}>Calculando…</p>}
        {vista && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, minWidth: 720 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  <th scope="col" style={{ padding: 6 }}>Producto</th>
                  <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Stock</th>
                  <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Costo</th>
                  <th scope="col" style={{ padding: 6, textAlign: 'right' }}>Margen</th>
                  <th scope="col" style={{ padding: 6 }}>Precio de venta</th>
                </tr>
              </thead>
              <tbody>
                {porProducto.map((l, i) => {
                  const total = vista.lineas.filter((x) => x.productoId === l.productoId).reduce((a, x) => a + x.cantidad, 0)
                  const sube = l.costoNuevo > l.costoActual
                  return (
                    <tr key={l.productoId} style={{ animation: 'rise .35s both', animationDelay: `${i * 40}ms` }}>
                      <td style={celda}><strong>{l.producto}</strong><span style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>+{total} {l.unidad} a {formatoPesos(l.costoUnitario)}/{l.unidad}</span></td>
                      <td className="numeros" style={{ ...celda, textAlign: 'right', whiteSpace: 'nowrap' }}>{Math.max(0, l.stockActual - total + l.cantidad)} → <strong>{Math.max(0, l.stockActual) + l.cantidad}</strong></td>
                      <td className="numeros" style={{ ...celda, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {formatoPesos(l.costoActual)} → <strong style={{ color: sube ? 'var(--warnt)' : 'var(--okt)' }}>{formatoPesos(l.costoNuevo)}</strong>
                      </td>
                      <td className="numeros" style={{ ...celda, textAlign: 'right' }}>{String(l.margen).replace('.', ',')} %</td>
                      <td style={celda}>
                        {l.seVende ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <input className="campo" inputMode="numeric" aria-label={`Precio de venta de ${l.producto}`} value={precios[l.productoId] ?? ''}
                              onChange={(e) => setPrecios((p) => ({ ...p, [l.productoId]: dinero(e.target.value) }))} style={{ height: 40, fontSize: 14, minWidth: 110 }} />
                            {l.precioSugerido > 0 && leerEntero(precios[l.productoId] ?? '') !== l.precioSugerido ? (
                              <button type="button" className="chip" style={{ ['--chip' as string]: '#2EE6A8', whiteSpace: 'nowrap', fontSize: 12 }}
                                onClick={() => setPrecios((p) => ({ ...p, [l.productoId]: formatoMiles(l.precioSugerido) }))}
                                aria-label={`Usar el precio sugerido de ${formatoPesos(l.precioSugerido)} para ${l.producto}`}>
                                Usar sugerido {formatoPesos(l.precioSugerido)}
                              </button>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{leerEntero(precios[l.productoId] ?? '') === l.precioActual ? 'precio actual' : `antes ${formatoPesos(l.precioActual)}`}</span>
                            )}
                          </div>
                        ) : <span style={{ fontSize: 12, color: 'var(--muted)' }}>Insumo: no se vende directo</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="boton boton-borde" style={{ flex: '1 1 160px' }} onClick={onCerrar}>Volver</button>
          <button type="button" className="boton boton-menta" style={{ flex: '2 1 240px' }} disabled={!vista || enviando} onClick={confirmar}>
            Confirmar y sumar al inventario
          </button>
        </div>
      </div>
    </Dialogo>
  )
}

export function DialogoAnular({ factura, onCerrar, onAnulada }: { factura: FacturaCompra | null; onCerrar: () => void; onAnulada: (f: FacturaCompra) => void }): JSX.Element | null {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { setMotivo(''); setError('') }, [factura])
  if (!factura) return null

  const anular = async (): Promise<void> => {
    if (!motivo.trim()) { setError('Escribe por qué se anula.'); return }
    setEnviando(true)
    try { onAnulada(await pedir(zey.facturas.anular(factura.id, motivo))) } catch (e) { setError(mensajeDe(e)) } finally { setEnviando(false) }
  }

  return (
    <Dialogo abierto titulo={`Anular factura ${factura.numero}`} onCerrar={onCerrar} estiloPanel={{ maxWidth: 520 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 24 }}>¿Anular la factura {factura.numero}?</h2>
        <p style={{ margin: 0, fontSize: 14 }}>
          Se restará del inventario lo que entró con ella ({factura.lineas.map((l) => `${l.cantidad} ${l.unidad} de ${l.producto}`).join(', ')}) y el costo volverá al de antes.
          La factura no se borra: queda anulada con tu nombre y el motivo.
        </p>
        <label className="etiqueta-campo">Motivo
          <input className="campo" value={motivo} maxLength={300} autoFocus onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. la registré dos veces, precios mal digitados" />
        </label>
        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="boton boton-borde" style={{ flex: 1 }} onClick={onCerrar}>No, volver</button>
          <button type="button" disabled={enviando} onClick={anular} style={{ flex: 1, height: 48, borderRadius: 14, border: 0, background: '#FF6B6B', color: '#14112B', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
            Sí, anular factura
          </button>
        </div>
      </div>
    </Dialogo>
  )
}
