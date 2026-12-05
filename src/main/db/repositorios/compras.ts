// Proveedores, pedido sugerido y órdenes de compra. Al recibir una orden se crea un borrador de factura:
// la mercancía entra al inventario cuando se confirma esa factura (repositorios/facturas.ts).
import type Database from 'better-sqlite3'
import type { EstadoOrden, OrdenCompra, Proveedor, SugerenciaPedido } from '@compartido/tipos'
import { cantidadSugerida } from '@compartido/reglas/compras'
import { guardarBorrador, hoyLocal } from './facturas'

export function listarProveedores(db: Database.Database, empresaId: number): Proveedor[] {
  return db.prepare(`SELECT id, nombre, COALESCE(contacto, '') AS contacto, COALESCE(telefono, '') AS telefono, COALESCE(dias_entrega, 0) AS diasEntrega
    FROM proveedores WHERE empresa_id = ? ORDER BY id`).all(empresaId) as Proveedor[]
}

export function guardarProveedor(db: Database.Database, empresaId: number, p: Omit<Proveedor, 'id'> & { id?: number }): Proveedor {
  if (!p.nombre.trim()) throw new Error('Escribe el nombre del proveedor.')
  if (!Number.isInteger(p.diasEntrega) || p.diasEntrega < 0 || p.diasEntrega > 365) throw new Error('Los días de entrega deben ser un número entre 0 y 365.')
  const telefono = p.telefono.replace(/[^\d+]/g, '')
  const v = [p.nombre.trim(), p.contacto.trim(), telefono, p.diasEntrega]
  if (p.id) {
    db.prepare('UPDATE proveedores SET nombre = ?, contacto = ?, telefono = ?, dias_entrega = ? WHERE id = ? AND empresa_id = ?').run(...v, p.id, empresaId)
    return { id: p.id, nombre: p.nombre.trim(), contacto: p.contacto.trim(), telefono, diasEntrega: p.diasEntrega }
  }
  const id = Number(db.prepare('INSERT INTO proveedores (nombre, contacto, telefono, dias_entrega, empresa_id) VALUES (?, ?, ?, ?, ?)').run(...v, empresaId).lastInsertRowid)
  return { id, nombre: p.nombre.trim(), contacto: p.contacto.trim(), telefono, diasEntrega: p.diasEntrega }
}

/** Pedido sugerido: productos del proveedor (o sin proveedor, con null) cuyo stock está por debajo del mínimo. */
export function pedidoSugerido(db: Database.Database, empresaId: number, proveedorId: number | null): SugerenciaPedido[] {
  const filas = db.prepare(`SELECT id AS productoId, nombre, existencias, stock_minimo AS stockMinimo, costo
    FROM productos WHERE empresa_id = ? AND activo = 1 AND ${proveedorId === null ? 'proveedor_id IS NULL' : 'proveedor_id = ?'}
    ORDER BY CAST(existencias AS REAL) / MAX(stock_minimo, 1), nombre`)
    .all(...(proveedorId === null ? [empresaId] : [empresaId, proveedorId])) as Omit<SugerenciaPedido, 'cantidad'>[]
  return filas
    .map((f) => ({ ...f, cantidad: cantidadSugerida(f.existencias, f.stockMinimo) }))
    .filter((f) => f.cantidad > 0)
}

function siguienteCodigo(db: Database.Database, empresaId: number): string {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM ordenes_compra WHERE empresa_id = ?').get(empresaId) as { n: number }).n
  return `OC-${String(n + 1).padStart(4, '0')}`
}

export function obtenerOrden(db: Database.Database, empresaId: number, id: number): OrdenCompra {
  const o = db.prepare(`SELECT o.id, o.codigo, o.proveedor_id AS proveedorId, p.nombre AS proveedor, COALESCE(p.telefono, '') AS telefono,
      o.estado, o.total, o.fecha, o.factura_id AS facturaId
    FROM ordenes_compra o JOIN proveedores p ON p.id = o.proveedor_id WHERE o.id = ? AND o.empresa_id = ?`).get(id, empresaId) as Omit<OrdenCompra, 'lineas'> | undefined
  if (!o) throw new Error('Esa orden no existe.')
  const lineas = db.prepare(`SELECT d.producto_id AS productoId, COALESCE(p.nombre, 'Producto') AS nombre, d.cantidad, d.costo
    FROM detalle_orden d LEFT JOIN productos p ON p.id = d.producto_id WHERE d.orden_id = ? ORDER BY d.id`).all(id) as OrdenCompra['lineas']
  return { ...o, lineas }
}

export function listarOrdenes(db: Database.Database, empresaId: number): OrdenCompra[] {
  const ids = db.prepare('SELECT id FROM ordenes_compra WHERE empresa_id = ? ORDER BY id DESC LIMIT 8').all(empresaId) as { id: number }[]
  return ids.map((f) => obtenerOrden(db, empresaId, f.id))
}

/** Crea la orden con los productos marcados. Se valida que sean del proveedor y que las cantidades sean enteras. */
export function crearOrden(db: Database.Database, empresaId: number, proveedorId: number, lineas: { productoId: number; cantidad: number }[]): OrdenCompra {
  if (!db.prepare('SELECT 1 FROM proveedores WHERE id = ? AND empresa_id = ?').get(proveedorId, empresaId)) throw new Error('Elige un proveedor.')
  const validas = lineas.filter((l) => l.cantidad > 0)
  if (!validas.length) throw new Error('Marca al menos un producto para pedir.')
  const id = db.transaction(() => {
    const filas = validas.map((l) => {
      if (!Number.isInteger(l.cantidad) || l.cantidad > 100000) throw new Error('Hay una cantidad no válida en el pedido.')
      const p = db.prepare('SELECT id, costo FROM productos WHERE id = ? AND empresa_id = ? AND proveedor_id = ?').get(l.productoId, empresaId, proveedorId) as { id: number; costo: number } | undefined
      if (!p) throw new Error('Un producto del pedido no es de este proveedor.')
      return { ...l, costo: p.costo }
    })
    const total = filas.reduce((a, f) => a + f.cantidad * f.costo, 0)
    const orden = Number(db.prepare("INSERT INTO ordenes_compra (empresa_id, proveedor_id, codigo, estado, total) VALUES (?, ?, ?, 'Pedida', ?)")
      .run(empresaId, proveedorId, siguienteCodigo(db, empresaId), total).lastInsertRowid)
    const ins = db.prepare('INSERT INTO detalle_orden (orden_id, producto_id, cantidad, costo) VALUES (?, ?, ?, ?)')
    for (const f of filas) ins.run(orden, f.productoId, f.cantidad, f.costo)
    return orden
  })()
  return obtenerOrden(db, empresaId, id)
}

const SIGUIENTE: Record<EstadoOrden, EstadoOrden | null> = { 'Pedida': 'En camino', 'En camino': 'Recibida', 'Recibida': null }

/**
 * Avanza la orden: Pedida → En camino → Recibida. Al recibirla se crea un borrador de factura con sus productos
 * (cantidad y costo estimado): ahí se escribe el número, el flete y el IVA, y al confirmar entra la mercancía.
 */
export function avanzarOrden(db: Database.Database, empresaId: number, usuarioId: number, id: number): OrdenCompra {
  db.transaction(() => {
    const o = obtenerOrden(db, empresaId, id)
    const sig = SIGUIENTE[o.estado]
    if (!sig) throw new Error('Esta orden ya fue recibida.')
    db.prepare('UPDATE ordenes_compra SET estado = ? WHERE id = ?').run(sig, id)
    if (sig === 'Recibida') {
      const lineas = o.lineas.filter((l) => l.productoId && l.cantidad > 0)
        .map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, subtotal: Math.max(1, l.cantidad * l.costo) }))
      if (lineas.length) {
        const f = guardarBorrador(db, empresaId, usuarioId, {
          proveedorId: o.proveedorId, numero: '', fecha: hoyLocal(), flete: 0, otrosCostos: 0, iva: 0, reparto: 'valor',
          observaciones: `Recibida desde la orden ${o.codigo}`, lineas
        })
        db.prepare('UPDATE facturas_compra SET orden_id = ? WHERE id = ?').run(id, f.id)
        db.prepare('UPDATE ordenes_compra SET factura_id = ? WHERE id = ?').run(f.id, id)
      }
    }
  })()
  return obtenerOrden(db, empresaId, id)
}
