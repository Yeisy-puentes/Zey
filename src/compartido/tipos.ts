// Tipos que comparten el proceso principal (base de datos) y la interfaz.
// Todo el dinero está en pesos enteros.

export type FormaFrasco = 'clasico' | 'atomizador' | 'facetado' | 'lujo' | 'redondo'
export type MedioPago = 'Efectivo' | 'Tarjeta' | 'Nequi'
export type TipoMovimiento = 'venta' | 'entrada' | 'salida' | 'ajuste' | 'devolucion' | 'compra' | 'anulacion_compra' | 'regalo'
/** Movimientos que se registran a mano desde Productos. */
export type TipoMovimientoManual = 'entrada' | 'salida' | 'ajuste' | 'devolucion'
export type NombreTema = 'morado' | 'electrico' | 'oceano' | 'energia' | 'claro'

export interface Empresa {
  id: number
  nombre: string
}

export interface Categoria {
  id: number
  nombre: string
  color: string
  /** Margen de ganancia (%) de la categoría; null = usa el margen general. */
  margen?: number | null
}

/** Tipo de producto configurable por empresa (Productos terminados, Esencias, Envases…). */
export interface TipoProducto {
  id: number
  nombre: string
  /** Clave del sistema ('terminado', 'esencia', 'envase', 'insumo') o null si lo creó la empresa. */
  clave: string | null
  unidadId: number | null
  /** true = se vende directo y llena los estantes del Panel. */
  seVende: boolean
  activo: boolean
  /** Productos activos de este tipo. */
  productos: number
}

/** Unidad de medida configurable por empresa. */
export interface Unidad {
  id: number
  nombre: string
  abreviatura: string
  clave: string | null
  activo: boolean
  productos: number
}

export interface Margenes {
  general: number
  categorias: { id: number; nombre: string; color: string; margen: number | null }[]
}

export interface Producto {
  id: number
  categoriaId: number | null
  categoria: string
  color: string
  codigo: string
  codigoBarras: string
  nombre: string
  precio: number
  costo: number
  existencias: number
  stockMinimo: number
  lote: string
  /** Mes de vencimiento en formato AAAA-MM, o vacío si no vence. */
  vence: string
  proveedorId: number | null
  tipoId: number | null
  tipo: string
  tipoClave: string | null
  seVende: boolean
  unidadId: number | null
  /** Abreviatura de la unidad (und, ml…). */
  unidad: string
  /** Margen propio del producto; null = usa el de su categoría o el general. */
  margen: number | null
  /** Margen que se aplica de verdad (propio, de la categoría o general). */
  margenEfectivo: number
  /** Si el producto respalda una esencia o un frasco de Fragancias. */
  esenciaId: number | null
  frascoId: number | null
}

/** Datos para crear (sin id) o editar (con id) un producto. */
export interface DatosProducto {
  id?: number
  categoriaId: number | null
  codigo: string
  codigoBarras: string
  nombre: string
  precio: number
  costo: number
  existencias: number
  stockMinimo: number
  lote: string
  vence: string
  proveedorId: number | null
  /** Sin tipo ni unidad: producto terminado, por unidad. */
  tipoId?: number | null
  unidadId?: number | null
  margen?: number | null
}

export interface Movimiento {
  id: number
  tipo: TipoMovimiento
  cantidad: number
  nota: string
  usuario: string
  fecha: string
  /** Costo unitario en el momento del movimiento (null en movimientos antiguos). */
  costoUnitario: number | null
  /** Existencia que quedó después de este movimiento. */
  saldo: number
}

export interface DatosMovimiento {
  productoId: number
  tipo: TipoMovimientoManual
  /** En entrada, salida y devolución: unidades. En ajuste: la existencia real contada. */
  cantidad: number
  nota?: string
}

export interface Esencia {
  id: number
  nombre: string
  familia: string
  color: string
  mlEnBodega: number
  capacidadMl: number
  costoPorMl: number
}

export interface Porcentaje {
  id: number
  valor: number
  nombre: string
}

export interface Tamano {
  id: number
  ml: number
}

export interface Frasco {
  id: number
  nombre: string
  forma: FormaFrasco
  costo: number
  valorExtra: number
  stock: number
}

export interface ConfiguracionFragancias {
  esencias: Esencia[]
  porcentajes: Porcentaje[]
  tamanos: Tamano[]
  /** Precio por clave `${tamanoId}-${porcentajeId}`. */
  precios: Record<string, number>
  frascos: Frasco[]
  costoMlAlcohol: number
}

export type LineaCobro =
  | { tipo: 'producto'; productoId: number; cantidad: number }
  | { tipo: 'fragancia'; esenciaId: number; porcentajeId: number; tamanoId: number; frascoId: number; cantidad: number }
  | { tipo: 'combo'; promocionId: number; cantidad: number; fragancias: EleccionFragancia[] }

export interface DatosCobro {
  medioPago: MedioPago
  lineas: LineaCobro[]
}

export interface ResultadoCobro {
  ventaId: number
  total: number
  medioPago: MedioPago
  descuentos: string[]
}

/** Respuesta de cada llamada a la base: o datos, o un mensaje de error para mostrar. */
export type Respuesta<T> = { ok: true; datos: T } | { ok: false; error: string }

// ── Etapa 2: sesión, empresa, roles, usuarios, catálogo y panel ──

export interface Sesion {
  usuario: { id: number; nombre: string; usuario: string }
  empresa: { id: number; nombre: string }
  rol: string
  permisos: string[]
  /** Empresas a las que esta persona puede entrar (para el selector del encabezado). */
  empresas: { id: number; nombre: string }[]
  /** Módulos opcionales encendidos en esta empresa. */
  modulos: { fragancias: boolean }
}

export interface EstadoInicio {
  /** true si todavía no hay ningún usuario con contraseña: se muestra el asistente de primer uso. */
  necesitaAsistente: boolean
  sesion: Sesion | null
  empresas: EmpresaInicio[]
  tema: NombreTema
}

export interface EmpresaInicio {
  id: number
  nombre: string
  tipo: string
  logo: string | null
}

export interface DatosAsistente {
  empresa: string
  tipo: string
  categorias: { id?: number; nombre: string; color: string }[]
  nombre: string
  usuario: string
  clave: string
  tema: NombreTema
  /** true = conservar los productos, esencias, proveedores y empleados de ejemplo; false = empezar desde cero. */
  ejemplo: boolean
}

export interface DatosEmpresa {
  id: number
  nombre: string
  tipo: string
  nit: string
  direccion: string
  telefono: string
  mensajeRecibo: string
  impresora: string
  /** Logo como data URL (o null si no hay). */
  logo: string | null
}

export interface Rol {
  id: number
  nombre: string
  permisos: string[]
}

export interface Usuario {
  id: number
  nombre: string
  usuario: string
  rolId: number
  activo: boolean
}

export interface DatosUsuario {
  nombre: string
  usuario: string
  clave: string
  rolId: number
}

export type TipoPromocion = 'Promoción' | 'Regalo' | 'Combo'

export interface ItemCombo {
  id?: number
  tipo: 'producto' | 'fragancia'
  /** 'producto' */
  productoId?: number | null
  producto?: string
  unidad?: string
  /** Costo actual del producto (para estimar el costo del combo). */
  costo?: number
  cantidad: number
  /** 'fragancia': tamaño fijo opcional, en ml (si no, se elige al vender). */
  tamanoMl?: number | null
  /** 'fragancia': cómo se muestra, ej. "Perfume 50 ml". */
  nombre?: string
}

export interface Promocion {
  id: number
  tipo: TipoPromocion
  nombre: string
  /** Descripción libre (en promociones antiguas era lo único que había). */
  incluye: string
  precio: number
  items: ItemCombo[]
  /** Promoción antigua solo con texto: hay que agregarle sus productos para poder venderla. */
  porRearmar: boolean
}

export type DatosPromocion = Omit<Promocion, 'id' | 'porRearmar'> & { id?: number }

/** Lo que se elige al vender cada "fragancia a preparar" de un combo. */
export interface EleccionFragancia {
  itemId: number
  esenciaId: number
  frascoId: number
  tamanoId: number
  /** Se da el porcentaje o directamente los ml de esencia. */
  porcentajeId?: number | null
  ml?: number | null
}

export interface CotizacionCombo {
  precio: number
  costo: number
  utilidad: number
  /** Qué se va a descontar, con nombre y unidad. */
  descuentos: { producto: string; cantidad: number; unidad: string; costo: number }[]
}

export interface EstanteCategoria {
  id: number
  nombre: string
  color: string
  /** Nivel de 0 a 100: promedio de existencias / mínimo de sus productos (cada uno hasta 100 %). */
  nivel: number
  referencias: number
  productos: { id: number; nombre: string; codigo: string; existencias: number; stockMinimo: number }[]
}

export interface MovimientoReciente {
  id: number
  tipo: TipoMovimiento
  descripcion: string
  cantidad: number
  fecha: string
}

export interface ResumenPanel {
  estantes: EstanteCategoria[]
  agotados: number
  ventasHoy: { total: number; cantidad: number; porHora: number[] }
  movimientos: MovimientoReciente[]
}

// ── Etapa 3: compras e informes ──

export interface Proveedor {
  id: number
  nombre: string
  contacto: string
  telefono: string
  diasEntrega: number
}

export interface SugerenciaPedido {
  productoId: number
  nombre: string
  existencias: number
  stockMinimo: number
  /** stock mínimo − existencias */
  cantidad: number
  costo: number
}

export type EstadoOrden = 'Pedida' | 'En camino' | 'Recibida'

export interface OrdenCompra {
  id: number
  codigo: string
  proveedorId: number
  proveedor: string
  telefono: string
  estado: EstadoOrden
  total: number
  fecha: string
  lineas: { productoId: number; nombre: string; cantidad: number; costo: number }[]
  /** Borrador de factura creado al recibir la orden. */
  facturaId: number | null
}

export type EstadoFactura = 'borrador' | 'confirmada' | 'anulada'

export interface LineaFactura {
  productoId: number
  producto: string
  unidad: string
  cantidad: number
  /** cantidad × precio unitario, en pesos */
  subtotal: number
  parteCostos: number
  parteIva: number
  /** Costo real por unidad (o por ml). */
  costoUnitario: number
  /** Al confirmar: cómo estaban el stock y el costo, y cómo quedó el costo. */
  stockAnterior: number | null
  costoAnterior: number | null
  costoNuevo: number | null
}

export interface FacturaCompra {
  id: number
  proveedorId: number
  proveedor: string
  numero: string
  /** AAAA-MM-DD */
  fecha: string
  flete: number
  otrosCostos: number
  iva: number
  reparto: 'valor' | 'cantidad'
  ivaNoDescontable: boolean
  observaciones: string
  estado: EstadoFactura
  subtotal: number
  total: number
  ordenId: number | null
  creadaPor: string
  confirmadaPor: string
  confirmadaEn: string | null
  anuladaPor: string
  anuladaEn: string | null
  motivoAnulacion: string
  lineas: LineaFactura[]
}

export interface ResumenFactura {
  id: number
  proveedorId: number
  proveedor: string
  numero: string
  fecha: string
  estado: EstadoFactura
  total: number
  iva: number
  lineas: number
}

/** Lo que manda la pantalla para guardar un borrador. */
export interface DatosFactura {
  id?: number
  proveedorId: number
  numero: string
  fecha: string
  flete: number
  otrosCostos: number
  iva: number
  reparto: 'valor' | 'cantidad'
  observaciones: string
  lineas: { productoId: number; cantidad: number; subtotal: number }[]
}

/** Antes de confirmar: cómo quedará cada producto y qué precio se sugiere. */
export interface VistaPreviaFactura {
  ivaNoDescontable: boolean
  lineas: {
    productoId: number
    producto: string
    unidad: string
    seVende: boolean
    cantidad: number
    costoUnitario: number
    stockActual: number
    costoActual: number
    costoNuevo: number
    margen: number
    precioActual: number
    precioSugerido: number
  }[]
}

export type TipoInforme = 'ventas' | 'inventario' | 'masVendidos' | 'sinMovimiento' | 'vencimientos' | 'compras' | 'utilidad' | 'porUsuario' | 'bajoMinimo' | 'iva'
export type PeriodoInforme = 'hoy' | 'semana' | 'mes' | 'ano'

export interface PuntoInforme {
  etiqueta: string
  valor: number
  /** Valor del período anterior (si se puede comparar). */
  anterior?: number
  /** Columna que todavía no llega (por ejemplo, diciembre cuando estamos en noviembre). */
  futuro?: boolean
}

export interface Informe {
  tipo: TipoInforme
  periodo: PeriodoInforme
  titulo: string
  rango: string
  /** 'pesos' o 'unidades': cómo mostrar los valores. */
  unidad: 'pesos' | 'unidades'
  total: number
  /** Texto de variación, por ejemplo "+12 % vs. período anterior". Vacío si no aplica. */
  variacion: string
  variacionPositiva: boolean
  /** true si la serie es en el tiempo y se puede comparar con el período anterior. */
  comparable: boolean
  serie: PuntoInforme[]
  /** Columna que se resalta: la del momento actual (en series de tiempo) o la mayor. */
  destacado: number
  categorias: { nombre: string; color: string; valor: number; porcentaje: number }[]
  masVendidos: { nombre: string; cantidad: number }[]
  frases: { marca: string; texto: string; color: string }[]
  /** Tablas de detalle debajo de la gráfica (y en el PDF y el Excel). */
  tablas: TablaInforme[]
}

export type FormatoColumna = 'texto' | 'pesos' | 'numero' | 'porcentaje'

export interface TablaInforme {
  titulo: string
  columnas: { nombre: string; formato: FormatoColumna }[]
  filas: (string | number)[][]
  /** Fila de totales (null = celda vacía). */
  total?: (string | number | null)[]
  /** Aviso bajo la tabla, por ejemplo "Se muestran las 100 más recientes". */
  nota?: string
}

// ── Etapa 4: copias en Drive y actualizaciones ──

export interface EstadoDrive {
  /** false si esta copia de Zey no trae los datos de la app de Google. */
  configurado: boolean
  /** Correo de la cuenta conectada, o null. */
  correo: string | null
  carpeta: string
  frecuencia: 'hora' | 'cierre' | 'diaria'
  contenido: 'todo' | 'base' | 'informes'
  retencion: '30' | '90' | 'siempre'
  informeLunes: boolean
  /** Fecha (texto de SQLite, UTC) de la última copia. */
  ultima: string | null
  enCurso: boolean
  ultimoError: string | null
  /** Las copias incluyen todas las empresas: solo quien administra todas puede manejarlas. */
  administrable?: boolean
}

export interface CopiaDrive {
  id: number
  nombre: string
  tipo: 'base' | 'informe'
  tamano: number
  fecha: string
}

export interface ProgresoCopia {
  porcentaje: number
  texto: string
}

export interface EstadoActualizacion {
  version: string
  estado: 'desactivado' | 'buscando' | 'al-dia' | 'disponible' | 'descargando' | 'lista' | 'error'
  nueva?: string
  porcentaje?: number
  mensaje?: string
}

// ── Etapa 5: nómina ──

export interface Empleado {
  id: number
  nombre: string
  cargo: string
  salarioMensual: number
  comisionPct: number
  /** Usuario de Zey con el que vende (de ahí salen sus comisiones). */
  usuarioId: number | null
  activo: boolean
}

export interface FilaNomina {
  empleado: Empleado
  /** Ventas del empleado en el período (de ventas.usuario_id). */
  ventas: number
  salario: number
  auxilio: number
  comision: number
  deducciones: number
  neto: number
  /** Si ya se pagó este período: cómo y cuándo. */
  pago: { id: number; medio: string; fecha: string } | null
}

export interface Nomina {
  clave: string
  nombre: string
  filas: FilaNomina[]
  parametros: { saludPct: number; pensionPct: number; auxilioMensual: number; topeAuxilio: number }
}

export interface PagoNomina {
  id: number
  empleado: string
  periodo: string
  neto: number
  medio: string
  fecha: string
}

// ── Multiempresa ──

export interface DatosNuevaEmpresa {
  nombre: string
  tipo: string
  /** Copiar las categorías de la empresa actual. */
  copiarCategorias: boolean
  /** Copiar esencias, porcentajes, tamaños, precios y frascos de la empresa actual. */
  copiarFragancias: boolean
}

/** Usuario de otra empresa al que se le puede dar acceso a esta. */
export interface UsuarioDisponible {
  id: number
  nombre: string
  usuario: string
  empresas: string
}

// ── Recibos y ventas del día ──

export interface VentaDetalle {
  id: number
  fecha: string
  total: number
  medioPago: MedioPago
  vendedor: string
  anulada: boolean
  lineas: { descripcion: string; cantidad: number; precioUnitario: number }[]
}
