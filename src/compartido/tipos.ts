// Tipos que comparten el proceso principal (base de datos) y la interfaz.
// Todo el dinero está en pesos enteros.

export type FormaFrasco = 'clasico' | 'atomizador' | 'facetado' | 'lujo' | 'redondo'
export type MedioPago = 'Efectivo' | 'Tarjeta' | 'Nequi'
export type TipoMovimiento = 'venta' | 'entrada' | 'salida' | 'ajuste' | 'devolucion'
export type NombreTema = 'morado' | 'electrico' | 'oceano' | 'energia' | 'claro'

export interface Empresa {
  id: number
  nombre: string
}

export interface Categoria {
  id: number
  nombre: string
  color: string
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
}

export interface Movimiento {
  id: number
  tipo: TipoMovimiento
  cantidad: number
  nota: string
  usuario: string
  fecha: string
}

export interface DatosMovimiento {
  productoId: number
  tipo: Exclude<TipoMovimiento, 'venta'>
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
