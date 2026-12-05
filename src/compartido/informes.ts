// Tipos de informe: nombre, descripción y color de acento (Informes.dc.html).
import type { PeriodoInforme, TipoInforme } from './tipos'

export const INFORMES: { tipo: TipoInforme; titulo: string; descripcion: string; color: string }[] = [
  { tipo: 'ventas', titulo: 'Ventas', descripcion: 'Cuánto vendiste', color: '#F15BB5' },
  { tipo: 'inventario', titulo: 'Inventario valorizado', descripcion: 'Cuánto vale tu bodega', color: '#4CC9F0' },
  { tipo: 'masVendidos', titulo: 'Más vendidos', descripcion: 'Lo que más sale', color: '#FF6B6B' },
  { tipo: 'sinMovimiento', titulo: 'Sin movimiento', descripcion: 'Lo que no rota', color: '#FFB627' },
  { tipo: 'vencimientos', titulo: 'Vencimientos', descripcion: 'Lo que vence pronto', color: '#9B5DE5' },
  { tipo: 'compras', titulo: 'Compras', descripcion: 'Por fecha y proveedor', color: '#2EE6A8' },
  { tipo: 'utilidad', titulo: 'Utilidad', descripcion: 'Por venta, producto y combo', color: '#F15BB5' },
  { tipo: 'porUsuario', titulo: 'Por usuario', descripcion: 'Ventas de cada vendedor', color: '#4CC9F0' },
  { tipo: 'bajoMinimo', titulo: 'Bajo el mínimo', descripcion: 'Lo que hay que reponer', color: '#FF6B6B' },
  { tipo: 'iva', titulo: 'IVA', descripcion: 'En compras y ventas', color: '#9B5DE5' }
]

export const TITULOS = Object.fromEntries(INFORMES.map((i) => [i.tipo, i.titulo])) as Record<TipoInforme, string>
export const colorInforme = (t: TipoInforme): string => INFORMES.find((i) => i.tipo === t)?.color ?? '#F15BB5'

export const PERIODOS: { periodo: PeriodoInforme; nombre: string }[] = [
  { periodo: 'hoy', nombre: 'Hoy' },
  { periodo: 'semana', nombre: 'Semana' },
  { periodo: 'mes', nombre: 'Mes' },
  { periodo: 'ano', nombre: 'Año' }
]
