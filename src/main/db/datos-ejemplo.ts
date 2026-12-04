// Datos de ejemplo de una perfumería. Solo se cargan si la base está vacía (sin empresas).
import type Database from 'better-sqlite3'
import { crearProductoDeInsumo, idTipo, idUnidad, prepararEmpresa } from './repositorios/inventario'

const PERMISOS_TODOS = [
  'vender', 'ver_productos', 'editar_productos', 'compras', 'informes',
  'nomina', 'ajustes', 'anular_ventas', 'preparar_fragancias'
]
const ROLES: [string, string[]][] = [
  ['Administrador', PERMISOS_TODOS],
  ['Vendedor', ['vender', 'ver_productos', 'preparar_fragancias']],
  ['Bodega', ['ver_productos', 'editar_productos', 'compras']],
  ['Contador', ['informes', 'nomina']]
]

const CATEGORIAS: [string, string][] = [
  ['Fragancias', '#F15BB5'],
  ['Splash y body mist', '#FF6B6B'],
  ['Cremas', '#FFB627'],
  ['Maquillaje', '#9B5DE5'],
  ['Lámparas', '#4CC9F0'],
  ['Aceites aromáticos', '#2EE6A8'],
  ['Promociones y regalos', '#E0703A']
]

// [nombre, categoría, código, código de barras, precio, costo, existencias, mínimo, lote, vence AAAA-MM]
const PRODUCTOS: [string, string, string, string, number, number, number, number, string, string][] = [
  ['Eau de parfum floral 100 ml', 'Fragancias', 'PER-0112', '7701234000112', 189000, 104000, 18, 24, 'A2611', '2029-03'],
  ['Eau de toilette frutal 50 ml', 'Fragancias', 'PER-0130', '7701234000130', 129000, 78000, 4, 20, 'B1044', '2028-08'],
  ['Parfum oriental 90 ml', 'Fragancias', 'PER-0145', '7701234000145', 245000, 135000, 11, 15, 'A3170', '2030-01'],
  ['Eau de toilette amaderada 100 ml', 'Fragancias', 'PER-0210', '7701234000210', 175000, 105000, 7, 18, 'C0912', '2029-06'],
  ['Parfum especiado 100 ml', 'Fragancias', 'PER-0233', '7701234000233', 230000, 140000, 3, 10, 'C2205', '2029-11'],
  ['Body mist vainilla 250 ml', 'Splash y body mist', 'SPL-0011', '7701234001011', 45000, 24000, 0, 30, 'S0381', '2027-02'],
  ['Splash coco 240 ml', 'Splash y body mist', 'SPL-0018', '7701234001018', 39000, 21000, 5, 30, 'S0410', '2027-05'],
  ['Crema humectante karité', 'Cremas', 'CRE-0105', '7701234002105', 52000, 28000, 22, 30, 'K7710', '2027-04'],
  ['Loción corporal vainilla', 'Cremas', 'CRE-0112', '7701234002112', 48000, 25000, 9, 24, 'K7802', '2027-09'],
  ['Labial mate rojo', 'Maquillaje', 'MAQ-0301', '7701234003301', 34000, 17000, 40, 45, 'M5520', '2027-09'],
  ['Base líquida tono medio', 'Maquillaje', 'MAQ-0315', '7701234003315', 68000, 29000, 26, 30, 'M5601', '2028-01'],
  ['Lámpara aromática cerámica', 'Lámparas', 'LAM-0501', '7701234004501', 89000, 46000, 6, 10, 'L0050', ''],
  ['Aceite para lámpara lavanda 30 ml', 'Aceites aromáticos', 'ACE-0601', '7701234005601', 18000, 8000, 25, 30, 'E1201', '2028-06'],
  ['Aceite para lámpara vainilla 30 ml', 'Aceites aromáticos', 'ACE-0602', '7701234005602', 18000, 8000, 9, 30, 'E1202', '2028-06'],
  ['Set perfume + crema', 'Promociones y regalos', 'SET-0401', '7701234006401', 215000, 120000, 4, 15, 'G0101', '2028-12'],
  ['Kit lámpara aromática', 'Promociones y regalos', 'SET-0410', '7701234006410', 115000, 62000, 3, 10, 'G0110', '']
]

// [nombre, contacto, días de entrega, categorías que surte]
const PROVEEDORES: [string, string, number, string[]][] = [
  ['Distribuidora de fragancias', 'Perfumes mujer y hombre', 3, ['Fragancias']],
  ['Cuidado personal mayorista', 'Body mist, splash y cremas', 2, ['Splash y body mist', 'Cremas']],
  ['Cosméticos al por mayor', 'Maquillaje', 5, ['Maquillaje']],
  ['Hogar y aromas', 'Lámparas, aceites y empaques de regalo', 4, ['Lámparas', 'Aceites aromáticos', 'Promociones y regalos']]
]

// [nombre, familia, color, ml en bodega, capacidad, costo por ml]
const ESENCIAS: [string, string, string, number, number, number][] = [
  ['Floral blanco', 'Mujer · floral', '#F15BB5', 820, 1000, 350],
  ['Vainilla oriental', 'Mujer · oriental', '#FFB627', 610, 1000, 380],
  ['Frutos rojos', 'Mujer · frutal', '#FF6B6B', 140, 1000, 320],
  ['Cítrico fresco', 'Unisex · cítrico', '#2EE6A8', 900, 1000, 300],
  ['Marino', 'Hombre · acuático', '#4CC9F0', 470, 1000, 330],
  ['Amaderado intenso', 'Hombre · amaderado', '#C8915A', 380, 1000, 400],
  ['Ámbar especiado', 'Unisex · especiado', '#E0703A', 260, 1000, 420],
  ['Lavanda suave', 'Unisex · aromático', '#9B5DE5', 720, 1000, 310]
]

const PORCENTAJES: [number, string][] = [[20, 'Eau de toilette'], [30, 'Eau de parfum'], [40, 'Extracto']]
const TAMANOS = [30, 50, 100]
// Filas = tamaños (30, 50, 100 ml), columnas = porcentajes (20, 30, 40 %).
const PRECIOS = [
  [25000, 30000, 35000],
  [35000, 42000, 50000],
  [55000, 68000, 80000]
]

// [nombre, forma, valor extra, costo, stock]
const FRASCOS: [string, string, number, number, number][] = [
  ['Clásico de vidrio', 'clasico', 0, 3000, 85],
  ['Atomizador de bolsillo', 'atomizador', 5000, 4500, 60],
  ['Facetado premium', 'facetado', 15000, 9000, 40],
  ['Lujo con estuche', 'lujo', 30000, 16000, 2]
]

export function cargarDatosDeEjemplo(db: Database.Database): void {
  const hay = db.prepare('SELECT COUNT(*) AS n FROM empresas').get() as { n: number }
  if (hay.n > 0) return

  db.transaction(() => {
    db.prepare("INSERT INTO empresas (id, nombre, mensaje_recibo) VALUES (1, 'Perfumería de ejemplo', '¡Gracias por tu compra!')").run()
    const conf = db.prepare('INSERT INTO configuracion (empresa_id, clave, valor) VALUES (1, ?, ?)')
    conf.run('tema', 'morado')
    conf.run('costo_ml_alcohol', '40')
    prepararEmpresa(db, 1, true)

    const insRol = db.prepare('INSERT INTO roles (empresa_id, nombre) VALUES (1, ?)')
    const insPermiso = db.prepare('INSERT INTO permisos_rol (rol_id, permiso) VALUES (?, ?)')
    for (const [nombre, permisos] of ROLES) {
      const rolId = insRol.run(nombre).lastInsertRowid
      for (const p of permisos) insPermiso.run(rolId, p)
    }
    // Usuario inicial sin contraseña utilizable: el asistente de la Etapa 2 le asigna una.
    db.prepare("INSERT INTO usuarios (id, empresa_id, rol_id, nombre, usuario, clave_hash) VALUES (1, 1, 1, 'Administración', 'admin', '!')").run()
    db.prepare('INSERT INTO accesos (usuario_id, empresa_id, rol_id) VALUES (1, 1, 1)').run()

    const catIds = new Map<string, number | bigint>()
    const insCat = db.prepare('INSERT INTO categorias (empresa_id, nombre, color) VALUES (1, ?, ?)')
    for (const [nombre, color] of CATEGORIAS) catIds.set(nombre, insCat.run(nombre, color).lastInsertRowid)

    // Proveedores de ejemplo y qué categorías surten
    const provIds = new Map<string, number | bigint>()
    const insProv = db.prepare('INSERT INTO proveedores (empresa_id, nombre, contacto, telefono, dias_entrega) VALUES (1, ?, ?, ?, ?)')
    for (const [nombre, contacto, dias, cats] of PROVEEDORES) {
      const id = insProv.run(nombre, contacto, '', dias).lastInsertRowid
      for (const c of cats) provIds.set(c, id)
    }

    const insProd = db.prepare(`INSERT INTO productos
      (empresa_id, categoria_id, nombre, codigo, codigo_barras, precio, costo, existencias, stock_minimo, lote, vence, proveedor_id, tipo_id, unidad_id)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const terminado = idTipo(db, 1, 'terminado'), und = idUnidad(db, 1, 'und')
    const insMov = db.prepare(`INSERT INTO movimientos_inventario (empresa_id, usuario_id, tipo, producto_id, cantidad, nota)
      VALUES (1, 1, 'entrada', ?, ?, 'Inventario inicial')`)
    for (const [nombre, cat, codigo, barras, precio, costo, existencias, minimo, lote, vence] of PRODUCTOS) {
      const id = insProd.run(catIds.get(cat), nombre, codigo, barras, precio, costo, existencias, minimo, lote, vence, provIds.get(cat) ?? null, terminado, und).lastInsertRowid
      if (existencias > 0) insMov.run(id, existencias)
    }

    // Cada esencia y cada frasco es también un producto: ahí viven su stock y su costo.
    const insEs = db.prepare('INSERT INTO esencias (empresa_id, nombre, familia, color, capacidad_ml, producto_id) VALUES (1, ?, ?, ?, ?, ?)')
    for (const [nombre, familia, color, ml, capacidad, costo] of ESENCIAS) {
      insEs.run(nombre, familia, color, capacidad, crearProductoDeInsumo(db, 1, 1, { nombre, clave: 'esencia', costo, existencias: ml }))
    }

    const pctIds = PORCENTAJES.map(([v, n]) =>
      db.prepare('INSERT INTO porcentajes (empresa_id, valor, nombre) VALUES (1, ?, ?)').run(v, n).lastInsertRowid)
    const tamIds = TAMANOS.map((ml) => db.prepare('INSERT INTO tamanos (empresa_id, ml) VALUES (1, ?)').run(ml).lastInsertRowid)
    const insPrecio = db.prepare('INSERT INTO precios_fragancia (tamano_id, porcentaje_id, precio) VALUES (?, ?, ?)')
    tamIds.forEach((t, ti) => pctIds.forEach((p, pi) => insPrecio.run(t, p, PRECIOS[ti][pi])))

    const insFr = db.prepare('INSERT INTO frascos (empresa_id, nombre, forma, valor_extra, producto_id) VALUES (1, ?, ?, ?, ?)')
    for (const [nombre, forma, extra, costo, stock] of FRASCOS) {
      insFr.run(nombre, forma, extra, crearProductoDeInsumo(db, 1, 1, { nombre, clave: 'envase', costo, existencias: stock }))
    }

    // Empleados de ejemplo: la administración vende con el usuario inicial; los demás se enlazan al crear sus usuarios.
    const insEmp = db.prepare('INSERT INTO empleados (empresa_id, usuario_id, nombre, cargo, salario_mensual, comision_pct) VALUES (1, ?, ?, ?, ?, ?)')
    insEmp.run(1, 'Administración', 'Administración', 2400000, 0)
    insEmp.run(null, 'Asesora de ventas', 'Asesora de ventas', 1600000, 3)
    insEmp.run(null, 'Auxiliar de bodega', 'Auxiliar de bodega', 1500000, 0)
  })()
}
