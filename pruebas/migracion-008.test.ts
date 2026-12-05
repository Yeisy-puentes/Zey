// La migración 008 pasa esencias y frascos a `productos` sin perder stock, costo ni historial.
import Database from 'better-sqlite3'
import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { obtenerFragancias } from '../src/main/db/repositorios/fragancias'
import { listarProductos } from '../src/main/db/repositorios/productos'
import { cobrarVenta } from '../src/main/db/repositorios/ventas'
import type { DatosCobro } from '../src/compartido/tipos'

const CARPETA = join(__dirname, '..', 'src', 'main', 'db', 'migraciones')
const archivos = readdirSync(CARPETA).filter((f) => f.endsWith('.sql')).sort()

function baseHasta(n: number): Database.Database {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  archivos.slice(0, n).forEach((f, i) => { db.exec(readFileSync(join(CARPETA, f), 'utf8')); db.pragma(`user_version = ${i + 1}`) })
  return db
}

function baseVersion7ConDatos(): Database.Database {
  const db = baseHasta(7)
  db.exec(`
    INSERT INTO empresas (id, nombre) VALUES (1, 'Perfumería Luz');
    INSERT INTO empresas (id, nombre, tipo) VALUES (2, 'Ferretería', 'Ferretería');
    INSERT INTO usuarios (id, empresa_id, nombre, usuario, clave_hash) VALUES (1, 1, 'Ana', 'ana', '!');
    INSERT INTO categorias (id, empresa_id, nombre) VALUES (1, 1, 'Cremas');
    INSERT INTO productos (id, empresa_id, categoria_id, nombre, precio, costo, existencias, stock_minimo) VALUES (1, 1, 1, 'Crema de manos', 15000, 8000, 12, 4);
    INSERT INTO esencias (id, empresa_id, nombre, ml_en_bodega, capacidad_ml, costo_por_ml) VALUES (1, 1, 'Lavanda', 640, 1000, 310), (2, 1, 'Marino', 0, 500, 330);
    INSERT INTO frascos (id, empresa_id, nombre, forma, costo, valor_extra, stock) VALUES (1, 1, 'Clásico', 'clasico', 3000, 0, 85), (2, 1, 'Lujo', 'lujo', 16000, 30000, 2);
    INSERT INTO porcentajes (id, empresa_id, valor) VALUES (1, 1, 30);
    INSERT INTO tamanos (id, empresa_id, ml) VALUES (1, 1, 100);
    INSERT INTO precios_fragancia VALUES (1, 1, 60000);
    INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, esencia_id, cantidad, nota) VALUES (1, 1, 'venta', 1, -30, 'Venta #1');
    INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, frasco_id, cantidad, nota) VALUES (1, 1, 'venta', 1, -1, 'Venta #1');
  `)
  return db
}

/** Aplica la 008 y las que siguen (como lo hace la app al abrir), cada una en su transacción. */
function aplicar008(db: Database.Database): void {
  for (let i = 7; i < archivos.length; i++) {
    db.transaction(() => { db.exec(readFileSync(join(CARPETA, archivos[i]), 'utf8')); db.pragma(`user_version = ${i + 1}`) })()
  }
}

describe('migración 008 · catálogo único', () => {
  it('cada esencia y frasco queda como producto con el mismo stock y costo', () => {
    const db = baseVersion7ConDatos()
    aplicar008(db)
    const f = obtenerFragancias(db, 1)
    expect(f.esencias.map((e) => [e.nombre, e.mlEnBodega, e.costoPorMl, e.capacidadMl])).toEqual([['Lavanda', 640, 310, 1000], ['Marino', 0, 330, 500]])
    expect(f.frascos.map((x) => [x.nombre, x.stock, x.costo, x.valorExtra])).toEqual([['Clásico', 85, 3000, 0], ['Lujo', 2, 16000, 30000]])
    const tipos = db.prepare(`SELECT p.nombre, t.clave, u.abreviatura FROM productos p JOIN tipos_producto t ON t.id = p.tipo_id
      JOIN unidades u ON u.id = p.unidad_id WHERE p.empresa_id = 1 ORDER BY p.id`).all()
    expect(tipos).toEqual([
      { nombre: 'Crema de manos', clave: 'terminado', abreviatura: 'und' },
      { nombre: 'Lavanda', clave: 'esencia', abreviatura: 'ml' },
      { nombre: 'Marino', clave: 'esencia', abreviatura: 'ml' },
      { nombre: 'Clásico', clave: 'envase', abreviatura: 'und' },
      { nombre: 'Lujo', clave: 'envase', abreviatura: 'und' }
    ])
  })

  it('el producto terminado no cambia y Vender sigue viendo solo lo que se vende', () => {
    const db = baseVersion7ConDatos()
    aplicar008(db)
    const lista = listarProductos(db, 1)
    expect(lista.map((p) => [p.nombre, p.existencias, p.costo, p.precio])).toEqual([['Crema de manos', 12, 8000, 15000]])
  })

  it('los movimientos viejos de esencias y frascos quedan en el kárdex de su producto', () => {
    const db = baseVersion7ConDatos()
    aplicar008(db)
    const filas = db.prepare(`SELECT p.nombre, m.cantidad FROM movimientos_inventario m JOIN productos p ON p.id = m.producto_id ORDER BY m.id`).all()
    expect(filas).toEqual([{ nombre: 'Lavanda', cantidad: -30 }, { nombre: 'Clásico', cantidad: -1 }])
  })

  it('cada empresa recibe sus tipos y unidades; Fragancias se enciende solo donde se usa', () => {
    const db = baseVersion7ConDatos()
    aplicar008(db)
    const n = (E: number): number => (db.prepare('SELECT COUNT(*) AS n FROM tipos_producto WHERE empresa_id = ?').get(E) as { n: number }).n
    expect(n(1)).toBe(4)
    expect(n(2)).toBe(4)
    const modulo = (E: number): string => (db.prepare("SELECT valor FROM configuracion WHERE empresa_id = ? AND clave = 'modulo_fragancias'").get(E) as { valor: string }).valor
    expect(modulo(1)).toBe('1')
    expect(modulo(2)).toBe('0')
  })

  it('vender una fragancia después de migrar descuenta del producto de la esencia y del frasco', () => {
    const db = baseVersion7ConDatos()
    aplicar008(db)
    cobrarVenta(db, 1, 1, { medioPago: 'Efectivo', lineas: [{ tipo: 'fragancia', esenciaId: 1, porcentajeId: 1, tamanoId: 1, frascoId: 1, cantidad: 1 }] } as DatosCobro)
    const f = obtenerFragancias(db, 1)
    expect(f.esencias[0].mlEnBodega).toBe(610)
    expect(f.frascos[0].stock).toBe(84)
  })

  it('si algo falla, la base queda como estaba', () => {
    const db = baseVersion7ConDatos()
    db.exec('CREATE TABLE unidades (x)') // choca con la tabla que crea la 008 a mitad de camino
    expect(() => aplicar008(db)).toThrow()
    expect(db.pragma('user_version', { simple: true })).toBe(7)
    expect((db.prepare('SELECT ml_en_bodega FROM esencias WHERE id = 1').get() as { ml_en_bodega: number }).ml_en_bodega).toBe(640)
  })
})

describe('registro de migraciones', () => {
  it('cada archivo .sql de la carpeta está en la lista que aplica la app, en orden', () => {
    const conexion = readFileSync(join(__dirname, '..', 'src', 'main', 'db', 'conexion.ts'), 'utf8')
    const importados = [...conexion.matchAll(/from '\.\/migraciones\/([^']+)\.sql\?raw'/g)].map((m) => `${m[1]}.sql`)
    expect(importados).toEqual(archivos)
    const lista = conexion.match(/MIGRACIONES = \[([^\]]+)\]/)![1].split(',').map((x) => x.trim())
    expect(lista).toHaveLength(archivos.length)
  })
})
