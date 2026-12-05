// Formulario de factura de compra (borrador): encabezado, líneas y reparto del flete en vivo.
// Guardar no toca el inventario; eso pasa al confirmar.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { DatosFactura, FacturaCompra, Producto, Proveedor } from '@compartido/tipos'
import { calcularFactura } from '@compartido/reglas/compras'
import { formatoMiles, formatoPesos, leerEntero } from '@compartido/reglas/dinero'
import { mensajeDe, pedir, zey } from '@/api'
import Dialogo from '@/componentes/comunes/Dialogo'
import Lista from '@/componentes/comunes/Lista'
import BuscadorProducto from '@/componentes/comunes/BuscadorProducto'
import { useProductoRapido } from '@/estado/productoRapido'

interface Linea { clave: number; producto: Producto | null; cantidad: string; precio: string; subtotal: string }

interface Props {
  abierto: boolean
  /** null = factura nueva */
  factura: FacturaCompra | null
  proveedores: Proveedor[]
  productos: Producto[]
  ivaNoDescontable: boolean
  onCerrar: () => void
  /** confirmar = la persona pidió "Guardar y confirmar". */
  onGuardada: (f: FacturaCompra, confirmar: boolean) => void
  onProductoCreado: (p: Producto) => void
}

const hoy = (): string => {
  const d = new Date(), n = (x: number): string => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}`
}
const dinero = (v: string): string => { const d = v.replace(/\D/g, ''); return d ? formatoMiles(parseInt(d, 10)) : '' }

let siguienteClave = 1
const lineaVacia = (): Linea => ({ clave: siguienteClave++, producto: null, cantidad: '', precio: '', subtotal: '' })

export default function FormularioFactura({ abierto, factura, proveedores, productos, ivaNoDescontable, onCerrar, onGuardada, onProductoCreado }: Props): JSX.Element | null {
  const nuevoProducto = useProductoRapido()
  const [proveedorId, setProveedorId] = useState('')
  const [numero, setNumero] = useState('')
  const [fecha, setFecha] = useState(hoy())
  const [flete, setFlete] = useState('')
  const [otros, setOtros] = useState('')
  const [iva, setIva] = useState('')
  const [reparto, setReparto] = useState<'valor' | 'cantidad'>('valor')
  const [observaciones, setObservaciones] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([lineaVacia()])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const productosRef = useRef(productos)
  productosRef.current = productos

  useEffect(() => {
    if (!abierto) return
    setError('')
    if (factura) {
      setProveedorId(String(factura.proveedorId)); setNumero(factura.numero); setFecha(factura.fecha)
      setFlete(factura.flete ? formatoMiles(factura.flete) : ''); setOtros(factura.otrosCostos ? formatoMiles(factura.otrosCostos) : '')
      setIva(factura.iva ? formatoMiles(factura.iva) : ''); setReparto(factura.reparto); setObservaciones(factura.observaciones)
      setLineas(factura.lineas.map((l) => ({
        clave: siguienteClave++,
        producto: productosRef.current.find((p) => p.id === l.productoId) ?? null,
        cantidad: String(l.cantidad), subtotal: formatoMiles(l.subtotal), precio: formatoMiles(Math.round(l.subtotal / l.cantidad))
      })).concat([lineaVacia()]))
    } else {
      setProveedorId(String(proveedores[0]?.id ?? '')); setNumero(''); setFecha(hoy()); setFlete(''); setOtros(''); setIva('')
      setReparto('valor'); setObservaciones(''); setLineas([lineaVacia()])
    }
  }, [abierto, factura]) // eslint-disable-line react-hooks/exhaustive-deps

  const poner = (clave: number, cambio: Partial<Linea>): void => setLineas((ls) => {
    const nuevas = ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l))
    // Siempre queda una línea vacía al final para seguir agregando.
    return nuevas[nuevas.length - 1].producto ? [...nuevas, lineaVacia()] : nuevas
  })
  // Precio unitario y subtotal se calculan uno a partir del otro.
  const cambiarCantidad = (l: Linea, v: string): void => {
    const cant = leerEntero(v), precio = leerEntero(l.precio)
    poner(l.clave, { cantidad: v.replace(/\D/g, ''), subtotal: cant && precio ? formatoMiles(cant * precio) : l.subtotal })
  }
  const cambiarPrecio = (l: Linea, v: string): void => {
    const cant = leerEntero(l.cantidad), precio = leerEntero(v)
    poner(l.clave, { precio: dinero(v), subtotal: cant && precio ? formatoMiles(cant * precio) : '' })
  }
  const cambiarSubtotal = (l: Linea, v: string): void => {
    const cant = leerEntero(l.cantidad), sub = leerEntero(v)
    poner(l.clave, { subtotal: dinero(v), precio: cant && sub ? formatoMiles(Math.round(sub / cant)) : l.precio })
  }
  const quitar = (clave: number): void => setLineas((ls) => (ls.length > 1 ? ls.filter((l) => l.clave !== clave) : [lineaVacia()]))

  const completas = lineas.filter((l) => l.producto)
  const calc = useMemo(() => calcularFactura(
    completas.map((l) => ({ cantidad: leerEntero(l.cantidad), subtotal: leerEntero(l.subtotal) })),
    { flete: leerEntero(flete), otrosCostos: leerEntero(otros), iva: leerEntero(iva), reparto, ivaNoDescontable }
  ), [completas, flete, otros, iva, reparto, ivaNoDescontable]) // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = async (e: FormEvent | null, confirmar: boolean): Promise<void> => {
    e?.preventDefault()
    if (!proveedorId) { setError('Elige el proveedor.'); return }
    if (!completas.length) { setError('Agrega al menos un producto.'); return }
    const mala = completas.find((l) => leerEntero(l.cantidad) <= 0 || leerEntero(l.subtotal) <= 0)
    if (mala) { setError(`Revisa ${mala.producto!.nombre}: la cantidad y el valor deben ser mayores que cero.`); return }
    if (confirmar && !numero.trim()) { setError('Escribe el número de la factura para confirmarla.'); return }
    const datos: DatosFactura = {
      id: factura?.id, proveedorId: Number(proveedorId), numero, fecha, flete: leerEntero(flete), otrosCostos: leerEntero(otros),
      iva: leerEntero(iva), reparto, observaciones,
      lineas: completas.map((l) => ({ productoId: l.producto!.id, cantidad: leerEntero(l.cantidad), subtotal: leerEntero(l.subtotal) }))
    }
    setGuardando(true)
    try {
      onGuardada(await pedir(zey.facturas.guardar(datos)), confirmar)
    } catch (err) { setError(mensajeDe(err)) } finally { setGuardando(false) }
  }

  const crearProducto = (clave: number, nombre: string): void => {
    nuevoProducto({ nombre, alCrear: (p) => { onProductoCreado(p); poner(clave, { producto: p }) } })
  }

  const fila = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }
  const celda = { padding: '6px 4px', verticalAlign: 'middle' as const }
  const numeroDerecha = { ...celda, textAlign: 'right' as const, whiteSpace: 'nowrap' as const }
  const titulo = factura ? `Factura ${factura.numero || 'sin número'} · borrador` : 'Nueva factura de compra'

  return (
    <Dialogo abierto={abierto} titulo={titulo} onCerrar={onCerrar} estiloPanel={{ maxWidth: 1120 }}>
      <form onSubmit={(e) => guardar(e, false)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 className="grotesca" style={{ margin: 0, fontSize: 26 }}>{titulo}</h2>

        <div style={fila}>
          <label className="etiqueta-campo">Proveedor
            <Lista className="campo" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </Lista>
          </label>
          <label className="etiqueta-campo">Número de factura
            <input className="campo" value={numero} maxLength={40} onChange={(e) => setNumero(e.target.value)} placeholder="FV-1234" autoFocus={!factura} />
          </label>
          <label className="etiqueta-campo">Fecha
            <input className="campo" type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} />
          </label>
        </div>

        <div style={{ overflowX: 'auto', borderRadius: 16, background: 'rgba(var(--ov),.04)', padding: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, minWidth: 860 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em' }}>
                <th scope="col" style={{ ...celda, width: '34%' }}>Producto</th>
                <th scope="col" style={celda}>Cantidad</th>
                <th scope="col" style={celda}>Precio unitario</th>
                <th scope="col" style={celda}>Subtotal</th>
                <th scope="col" style={{ ...celda, textAlign: 'right' }}>Flete y otros</th>
                <th scope="col" style={{ ...celda, textAlign: 'right' }}>Costo real</th>
                <th scope="col" style={celda}><span className="solo-lector">Quitar</span></th>
              </tr>
            </thead>
            <tbody>
              {lineas.map((l, i) => {
                const k = completas.indexOf(l)
                const c = k >= 0 ? calc.lineas[k] : null
                return (
                  <tr key={l.clave} style={{ borderTop: '1px solid rgba(var(--ov),.08)', animation: 'rise .3s both' }}>
                    <td style={celda}>
                      <BuscadorProducto etiqueta={`Producto de la línea ${i + 1}`} productos={productos} valor={l.producto}
                        onElegir={(p) => poner(l.clave, { producto: p })} onCrear={(n) => crearProducto(l.clave, n)} />
                    </td>
                    <td style={celda}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input className="campo" inputMode="numeric" aria-label={`Cantidad de la línea ${i + 1}`} value={l.cantidad} disabled={!l.producto}
                          onChange={(e) => cambiarCantidad(l, e.target.value)} placeholder="0" style={{ height: 42, fontSize: 14, minWidth: 70 }} />
                        <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>{l.producto?.unidad ?? ''}</span>
                      </div>
                    </td>
                    <td style={celda}>
                      <input className="campo" inputMode="numeric" aria-label={`Precio unitario de la línea ${i + 1}`} value={l.precio} disabled={!l.producto}
                        onChange={(e) => cambiarPrecio(l, e.target.value)} placeholder="0" style={{ height: 42, fontSize: 14, minWidth: 90 }} />
                    </td>
                    <td style={celda}>
                      <input className="campo" inputMode="numeric" aria-label={`Subtotal de la línea ${i + 1}`} value={l.subtotal} disabled={!l.producto}
                        onChange={(e) => cambiarSubtotal(l, e.target.value)} placeholder="0" style={{ height: 42, fontSize: 14, minWidth: 100 }} />
                    </td>
                    <td className="numeros" style={{ ...numeroDerecha, color: 'var(--muted)' }}>{c ? formatoPesos(c.parteCostos) : '—'}</td>
                    <td className="numeros" style={{ ...numeroDerecha, fontWeight: 800 }}>
                      {c && c.costoUnitario > 0 ? <>{formatoPesos(c.costoUnitario)}<span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}> /{l.producto!.unidad}</span></> : '—'}
                    </td>
                    <td style={celda}>
                      {l.producto && (
                        <button type="button" onClick={() => quitar(l.clave)} aria-label={`Quitar ${l.producto.nombre}`}
                          style={{ width: 32, height: 32, borderRadius: '50%', border: 0, background: 'rgba(255,107,107,.16)', color: 'var(--badt)', fontWeight: 800, cursor: 'pointer' }}>×</button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 480px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={fila}>
              <label className="etiqueta-campo">Flete
                <input className="campo" inputMode="numeric" value={flete} onChange={(e) => setFlete(dinero(e.target.value))} placeholder="0" />
              </label>
              <label className="etiqueta-campo">Otros costos (opcional)
                <input className="campo" inputMode="numeric" value={otros} onChange={(e) => setOtros(dinero(e.target.value))} placeholder="Empaque, seguro…" />
              </label>
              <label className="etiqueta-campo">Repartir flete y otros
                <Lista className="campo" value={reparto} onChange={(e) => setReparto(e.target.value as 'valor' | 'cantidad')}>
                  <option value="valor">Según el valor de cada producto</option>
                  <option value="cantidad">Según la cantidad</option>
                </Lista>
              </label>
            </div>
            <div style={fila}>
              <label className="etiqueta-campo">IVA de la factura
                <span style={{ display: 'flex', gap: 6 }}>
                  <input className="campo" inputMode="numeric" value={iva} onChange={(e) => setIva(dinero(e.target.value))} placeholder="0" />
                  <button type="button" className="chip" style={{ ['--chip' as string]: '#4CC9F0', flex: 'none' }} disabled={!calc.subtotal}
                    onClick={() => setIva(formatoMiles(Math.round(calc.subtotal * 0.19)))} title="Calcular el 19 % del subtotal">19 %</button>
                </span>
              </label>
              <label className="etiqueta-campo" style={{ gridColumn: 'span 2' }}>Observaciones
                <input className="campo" value={observaciones} maxLength={500} onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej. llegó con una caja golpeada" />
              </label>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
              Costo real = (valor de compra + su parte del flete y otros costos) ÷ cantidad.{' '}
              {ivaNoDescontable ? 'El IVA suma al costo (está marcado como no descontable en Ajustes).' : 'El IVA se guarda aparte y no sube el costo.'}
            </p>
          </div>
          <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 6, padding: 16, borderRadius: 18, background: 'rgba(var(--ov),.06)' }}>
            {([['Subtotal', calc.subtotal], ['Flete y otros', leerEntero(flete) + leerEntero(otros)], ['IVA', leerEntero(iva)]] as const).map(([n, v]) => (
              <div key={n} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span style={{ color: 'var(--muted)' }}>{n}</span><span className="numeros">{formatoPesos(v)}</span></div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid rgba(var(--ov),.12)', paddingTop: 8 }}>
              <strong>Total</strong><span className="grotesca numeros" style={{ fontSize: 28 }}>{formatoPesos(calc.total)}</span>
            </div>
          </div>
        </div>

        {error && <div role="alert" className="aviso-error">{error}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={onCerrar} className="boton boton-borde" style={{ flex: '1 1 140px' }}>Cancelar</button>
          <button type="submit" disabled={guardando} className="boton boton-borde" style={{ flex: '1 1 180px' }}>Guardar borrador</button>
          <button type="button" disabled={guardando} onClick={() => guardar(null, true)} className="boton boton-menta" style={{ flex: '2 1 220px' }}>Guardar y confirmar →</button>
        </div>
      </form>
    </Dialogo>
  )
}
