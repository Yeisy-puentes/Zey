// Consultas de catálogo: categorías, productos y movimientos de inventario.
import type Database from 'better-sqlite3'
import type { Categoria, DatosMovimiento, DatosProducto, Movimiento, Producto } from '@compartido/tipos'
import { aplicarMovimiento } from '@compartido/reglas/stock'

const SELECT_PRODUCTO = `
  SELECT p.id, p.categoria_id AS categoriaId, COALESCE(c.nombre, 'Sin categoría') AS categoria,
         COALESCE(c.color, '#C9C4E6') AS color, COALESCE(p.codigo, '') AS codigo,
         COALESCE(p.codigo_barras, '') AS codigoBarras, p.nombre, p.precio, p.costo, p.existencias,
         p.stock_minimo AS stockMinimo, COALESCE(p.lote, '') AS lote, COALESCE(p.vence, '') AS vence, p.proveedor_id AS proveedorId
  FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id`

export function listarCategorias(db: Database.Database, empresaId: number): Categoria[] {
  return db.prepare('SELECT id, nombre, COALESCE(color, \'#C9C4E6\') AS color FROM categorias WHERE empresa_id = ? ORDER BY id').all(empresaId) as Categoria[]
}

export function listarProductos(db: Database.Database, empresaId: number): Producto[] {
  return db.prepare(`${SELECT_PRODUCTO} WHERE p.empresa_id = ? AND p.activo = 1 ORDER BY c.id, p.nombre`).all(empresaId) as Producto[]
}

export function obtenerProducto(db: Database.Database, empresaId: number, id: number): Producto {
  const p = db.prepare(`${SELECT_PRODUCTO} WHERE p.empresa_id = ? AND p.id = ?`).get(empresaId, id) as Producto | undefined
  if (!p) throw new Error('No se encontró el producto.')
  return p
}

function validar(d: DatosProducto): void {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre del producto.')
  for (const [campo, v] of [['precio', d.precio], ['costo', d.costo], ['existencias', d.existencias], ['stock mínimo', d.stockMinimo]] as const) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`El ${campo} debe ser un número entero sin negativos.`)
  }
  if (d.vence && !/^\d{4}-\d{2}$/.test(d.vence)) throw new Error('El vencimiento debe tener el formato año-mes.')
}

export function guardarProducto(db: Database.Database, empresaId: number, usuarioId: number, d: DatosProducto): Producto {
  validar(d)
  if (d.proveedorId && !db.prepare('SELECT 1 FROM proveedores WHERE id = ? AND empresa_id = ?').get(d.proveedorId, empresaId)) {
    throw new Error('Ese proveedor no existe.')
  }
  const valores = [d.categoriaId, d.nombre.trim(), d.codigo.trim(), d.codigoBarras.trim(), d.precio, d.costo, d.stockMinimo, d.lote.trim(), d.vence, d.proveedorId ?? null]
  if (d.id) {
    // Al editar no se cambian las existencias: para eso están los movimientos (quedan en el historial).
    db.prepare(`UPDATE productos SET categoria_id = ?, nombre = ?, codigo = ?, codigo_barras = ?, precio = ?, costo = ?,
      stock_minimo = ?, lote = ?, vence = ?, proveedor_id = ? WHERE id = ? AND empresa_id = ?`).run(...valores, d.id, empresaId)
    return obtenerProducto(db, empresaId, d.id)
  }
  const id = db.transaction(() => {
    const nuevo = Number(db.prepare(`INSERT INTO productos (categoria_id, nombre, codigo, codigo_barras, precio, costo, stock_minimo, lote, vence, proveedor_id, existencias, empresa_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...valores, d.existencias, empresaId).lastInsertRowid)
    if (d.existencias > 0) {
      db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, nota)
        VALUES (?, ?, 'entrada', ?, ?, 'Inventario inicial')`).run(empresaId, usuarioId, nuevo, d.existencias)
    }
    return nuevo
  })()
  return obtenerProducto(db, empresaId, id)
}

export function listarMovimientos(db: Database.Database, empresaId: number, productoId: number): Movimiento[] {
  return db.prepare(`SELECT m.id, m.tipo, m.cantidad, COALESCE(m.nota, '') AS nota, COALESCE(u.nombre, '') AS usuario, m.fecha
    FROM movimientos_inventario m LEFT JOIN usuarios u ON u.id = m.usuario_id
    WHERE m.empresa_id = ? AND m.producto_id = ? ORDER BY m.id DESC LIMIT 8`).all(empresaId, productoId) as Movimiento[]
}

/** Registra entrada, salida, ajuste o devolución. La cantidad guardada es el cambio con signo. */
export function registrarMovimiento(db: Database.Database, empresaId: number, usuarioId: number, d: DatosMovimiento): Producto {
  return db.transaction(() => {
    const actual = obtenerProducto(db, empresaId, d.productoId)
    const nuevo = aplicarMovimiento(actual.existencias, d.tipo, d.cantidad)
    if (nuevo === null) {
      throw new Error(d.tipo === 'salida' && d.cantidad > actual.existencias
        ? `Solo hay ${actual.existencias} unidades: no se puede sacar ${d.cantidad}.`
        : 'Escribe una cantidad válida (número entero mayor que cero).')
    }
    const cambio = nuevo - actual.existencias
    if (cambio === 0) throw new Error('La existencia ya es esa: no hay nada que ajustar.')
    db.prepare('UPDATE productos SET existencias = ? WHERE id = ?').run(nuevo, d.productoId)
    db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, nota)
      VALUES (?, ?, ?, ?, ?, ?)`).run(empresaId, usuarioId, d.tipo, d.productoId, cambio, d.nota?.trim() || null)
    return obtenerProducto(db, empresaId, d.productoId)
  })()
}

/** Quita un producto del catálogo. No se borra: sus ventas y movimientos pasados siguen en los informes. */
export function quitarProducto(db: Database.Database, empresaId: number, id: number): void {
  const r = db.prepare('UPDATE productos SET activo = 0 WHERE id = ? AND empresa_id = ? AND activo = 1').run(id, empresaId)
  if (r.changes === 0) throw new Error('Ese producto ya no está en el catálogo.')
}
