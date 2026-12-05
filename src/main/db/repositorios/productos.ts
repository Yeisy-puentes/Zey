// Catálogo único: productos de todos los tipos (terminados, esencias, envases, insumos…), kárdex y movimientos manuales.
import type Database from 'better-sqlite3'
import type { Categoria, DatosMovimiento, DatosProducto, Movimiento, Producto } from '@compartido/tipos'
import { aplicarMovimiento } from '@compartido/reglas/stock'
import { MARGEN_EFECTIVO, SE_VENDE, idTipo, idUnidad, margenGeneral, moduloFragancias, validarMargen } from './inventario'

const SELECT_PRODUCTO = `
  SELECT p.id, p.categoria_id AS categoriaId, COALESCE(c.nombre, 'Sin categoría') AS categoria,
         COALESCE(c.color, '#C9C4E6') AS color, COALESCE(p.codigo, '') AS codigo,
         COALESCE(p.codigo_barras, '') AS codigoBarras, p.nombre, p.precio, p.costo, p.existencias,
         p.stock_minimo AS stockMinimo, COALESCE(p.lote, '') AS lote, COALESCE(p.vence, '') AS vence, p.proveedor_id AS proveedorId,
         p.tipo_id AS tipoId, COALESCE(t.nombre, 'Productos terminados') AS tipo, t.clave AS tipoClave, COALESCE(t.se_vende, 1) AS seVende,
         p.unidad_id AS unidadId, COALESCE(u.abreviatura, 'und') AS unidad,
         p.margen, ${MARGEN_EFECTIVO} AS margenEfectivo,
         (SELECT e.id FROM esencias e WHERE e.producto_id = p.id) AS esenciaId,
         (SELECT f.id FROM frascos f WHERE f.producto_id = p.id) AS frascoId
  FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
    LEFT JOIN tipos_producto t ON t.id = p.tipo_id LEFT JOIN unidades u ON u.id = p.unidad_id`

type Fila = Omit<Producto, 'seVende'> & { seVende: number }
const aProducto = (f: Fila): Producto => ({ ...f, seVende: !!f.seVende })

export function listarCategorias(db: Database.Database, empresaId: number): Categoria[] {
  return db.prepare('SELECT id, nombre, COALESCE(color, \'#C9C4E6\') AS color, margen FROM categorias WHERE empresa_id = ? ORDER BY id').all(empresaId) as Categoria[]
}

/**
 * 'venta' = lo que se vende directo (Vender, alta rápida en Ajustes).
 * 'todos' = el catálogo completo, de los tipos visibles (pantalla Productos, Compras).
 */
export function listarProductos(db: Database.Database, empresaId: number, alcance: 'venta' | 'todos' = 'venta'): Producto[] {
  const filtro = alcance === 'venta' ? `AND ${SE_VENDE}` : 'AND COALESCE(t.activo, 1) = 1'
  return (db.prepare(`${SELECT_PRODUCTO} WHERE p.empresa_id = ? AND p.activo = 1 ${filtro} ORDER BY COALESCE(t.orden, 0), c.id, p.nombre`)
    .all(margenGeneral(db, empresaId), empresaId) as Fila[]).map(aProducto)
}

export function obtenerProducto(db: Database.Database, empresaId: number, id: number): Producto {
  const p = db.prepare(`${SELECT_PRODUCTO} WHERE p.empresa_id = ? AND p.id = ?`).get(margenGeneral(db, empresaId), empresaId, id) as Fila | undefined
  if (!p) throw new Error('No se encontró el producto.')
  return aProducto(p)
}

function validar(d: DatosProducto, seVende: boolean): void {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre del producto.')
  if (d.nombre.trim().length > 120) throw new Error('El nombre es muy largo.')
  for (const [campo, v] of [['precio', d.precio], ['costo', d.costo], ['existencias', d.existencias], ['stock mínimo', d.stockMinimo]] as const) {
    if (!Number.isInteger(v) || v < 0) throw new Error(`El ${campo} debe ser un número entero sin negativos.`)
  }
  if (seVende && d.precio <= 0) throw new Error('Escribe el precio de venta (mayor que cero).')
  if (d.vence && !/^\d{4}-\d{2}$/.test(d.vence)) throw new Error('El vencimiento debe tener el formato año-mes.')
}

export function guardarProducto(db: Database.Database, empresaId: number, usuarioId: number, d: DatosProducto): Producto {
  if (d.proveedorId && !db.prepare('SELECT 1 FROM proveedores WHERE id = ? AND empresa_id = ?').get(d.proveedorId, empresaId)) {
    throw new Error('Ese proveedor no existe.')
  }
  if (d.categoriaId && !db.prepare('SELECT 1 FROM categorias WHERE id = ? AND empresa_id = ?').get(d.categoriaId, empresaId)) {
    throw new Error('Esa categoría no existe.')
  }
  const tipoId = d.tipoId ?? idTipo(db, empresaId, 'terminado')
  const tipo = db.prepare('SELECT clave, se_vende AS seVende, unidad_id AS unidadId FROM tipos_producto WHERE id = ? AND empresa_id = ?').get(tipoId, empresaId) as { clave: string | null; seVende: number; unidadId: number | null } | undefined
  if (!tipo) throw new Error('Ese tipo de producto no existe.')
  const unidadId = d.unidadId ?? tipo.unidadId ?? idUnidad(db, empresaId, 'und')
  if (!db.prepare('SELECT 1 FROM unidades WHERE id = ? AND empresa_id = ?').get(unidadId, empresaId)) throw new Error('Esa unidad no existe.')
  validar(d, !!tipo.seVende)
  const margen = validarMargen(d.margen ?? null)
  const nombre = d.nombre.trim()

  return db.transaction(() => {
    const valores = [d.categoriaId, nombre, d.codigo.trim(), d.codigoBarras.trim(), d.precio, d.costo, d.stockMinimo, d.lote.trim(), d.vence, d.proveedorId ?? null, tipoId, unidadId, margen]
    if (d.id) {
      const actual = obtenerProducto(db, empresaId, d.id)
      // Una esencia o un frasco de Fragancias conserva su tipo y su unidad (ml / und): de eso depende el descuento al vender.
      if ((actual.esenciaId || actual.frascoId) && (tipoId !== actual.tipoId || unidadId !== actual.unidadId)) {
        throw new Error(`${actual.nombre} se usa en Fragancias: no se le puede cambiar el tipo ni la unidad.`)
      }
      // Al editar no se cambian las existencias: para eso están los movimientos (quedan en el kárdex).
      db.prepare(`UPDATE productos SET categoria_id = ?, nombre = ?, codigo = ?, codigo_barras = ?, precio = ?, costo = ?,
        stock_minimo = ?, lote = ?, vence = ?, proveedor_id = ?, tipo_id = ?, unidad_id = ?, margen = ? WHERE id = ? AND empresa_id = ?`).run(...valores, d.id, empresaId)
      if (actual.esenciaId) db.prepare('UPDATE esencias SET nombre = ? WHERE id = ?').run(nombre, actual.esenciaId)
      if (actual.frascoId) db.prepare('UPDATE frascos SET nombre = ? WHERE id = ?').run(nombre, actual.frascoId)
      return obtenerProducto(db, empresaId, d.id)
    }
    const nuevo = Number(db.prepare(`INSERT INTO productos (categoria_id, nombre, codigo, codigo_barras, precio, costo, stock_minimo, lote, vence, proveedor_id, tipo_id, unidad_id, margen, existencias, empresa_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(...valores, d.existencias, empresaId).lastInsertRowid)
    if (d.existencias > 0) {
      db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
        VALUES (?, ?, 'entrada', ?, ?, ?, 'Inventario inicial')`).run(empresaId, usuarioId, nuevo, d.existencias, d.costo)
    }
    // Una esencia nueva aparece de una vez en Fragancias (si el módulo está encendido), lista para preparar.
    if (tipo.clave === 'esencia' && moduloFragancias(db, empresaId)) {
      db.prepare("INSERT INTO esencias (empresa_id, nombre, familia, color, capacidad_ml, producto_id) VALUES (?, ?, '', '#9B5DE5', 1000, ?)").run(empresaId, nombre, nuevo)
    }
    return obtenerProducto(db, empresaId, nuevo)
  })()
}

/**
 * Kárdex del producto: entradas, compras, ventas, ajustes y anulaciones, de la más reciente a la más antigua,
 * con el costo del momento y la existencia que quedó después de cada una.
 */
export function listarMovimientos(db: Database.Database, empresaId: number, productoId: number, limite = 300): Movimiento[] {
  const p = db.prepare('SELECT existencias FROM productos WHERE id = ? AND empresa_id = ?').get(productoId, empresaId) as { existencias: number } | undefined
  if (!p) throw new Error('No se encontró el producto.')
  const filas = db.prepare(`SELECT m.id, m.tipo, m.cantidad, COALESCE(m.nota, '') AS nota, COALESCE(u.nombre, '') AS usuario, m.fecha,
      m.costo_unitario AS costoUnitario
    FROM movimientos_inventario m LEFT JOIN usuarios u ON u.id = m.usuario_id
    WHERE m.empresa_id = ? AND m.producto_id = ? ORDER BY m.id DESC LIMIT ?`).all(empresaId, productoId, Math.min(Math.max(1, limite), 2000)) as Omit<Movimiento, 'saldo'>[]
  // El saldo se calcula hacia atrás desde la existencia de hoy.
  let saldo = p.existencias
  return filas.map((m) => {
    const fila = { ...m, saldo }
    saldo -= m.cantidad
    return fila
  })
}

/** Registra entrada, salida, ajuste o devolución. La cantidad guardada es el cambio con signo. */
export function registrarMovimiento(db: Database.Database, empresaId: number, usuarioId: number, d: DatosMovimiento): Producto {
  if (!['entrada', 'salida', 'ajuste', 'devolucion'].includes(d.tipo)) throw new Error('Ese movimiento no se puede registrar a mano.')
  return db.transaction(() => {
    const actual = obtenerProducto(db, empresaId, d.productoId)
    const nuevo = aplicarMovimiento(actual.existencias, d.tipo, d.cantidad)
    if (nuevo === null) {
      throw new Error(d.tipo === 'salida' && d.cantidad > actual.existencias
        ? `Solo hay ${actual.existencias} ${actual.unidad}: no se puede sacar ${d.cantidad}.`
        : 'Escribe una cantidad válida (número entero mayor que cero).')
    }
    const cambio = nuevo - actual.existencias
    if (cambio === 0) throw new Error('La existencia ya es esa: no hay nada que ajustar.')
    db.prepare('UPDATE productos SET existencias = ? WHERE id = ?').run(nuevo, d.productoId)
    db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, costo_unitario, nota)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(empresaId, usuarioId, d.tipo, d.productoId, cambio, actual.costo, d.nota?.trim().slice(0, 200) || null)
    return obtenerProducto(db, empresaId, d.productoId)
  })()
}

/** Quita un producto del catálogo. No se borra: sus ventas y movimientos pasados siguen en los informes. */
export function quitarProducto(db: Database.Database, empresaId: number, id: number): void {
  const enFragancias = db.prepare('SELECT (SELECT COUNT(*) FROM esencias WHERE producto_id = ?) + (SELECT COUNT(*) FROM frascos WHERE producto_id = ?) AS n').get(id, id) as { n: number }
  if (enFragancias.n > 0) throw new Error('Este producto es una esencia o un frasco de Fragancias: no se puede quitar desde aquí.')
  const r = db.prepare('UPDATE productos SET activo = 0 WHERE id = ? AND empresa_id = ? AND activo = 1').run(id, empresaId)
  if (r.changes === 0) throw new Error('Ese producto ya no está en el catálogo.')
}
