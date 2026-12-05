// Permisos y secciones del menú (reglas-de-negocio.md · Roles y permisos).

export const PERMISOS = [
  'vender', 'ver_productos', 'editar_productos', 'compras', 'informes',
  'nomina', 'ajustes', 'anular_ventas', 'preparar_fragancias'
] as const

export type Permiso = (typeof PERMISOS)[number]

export const NOMBRE_PERMISO: Record<Permiso, string> = {
  vender: 'Vender',
  ver_productos: 'Ver productos',
  editar_productos: 'Crear y editar productos',
  compras: 'Compras y proveedores',
  informes: 'Ver informes',
  nomina: 'Nómina',
  ajustes: 'Ajustes y temas',
  anular_ventas: 'Anular ventas',
  preparar_fragancias: 'Preparar fragancias'
}

export function esPermiso(p: string): p is Permiso {
  return (PERMISOS as readonly string[]).includes(p)
}

export type Modulos = { fragancias: boolean }

/** Secciones del menú, en orden, con el permiso que las muestra (null = todos) y el módulo opcional que necesitan. */
export const SECCIONES: { ruta: string; nombre: string; permiso: Permiso | null; modulo?: keyof Modulos }[] = [
  { ruta: '/panel', nombre: 'Panel', permiso: null },
  { ruta: '/productos', nombre: 'Productos', permiso: 'ver_productos' },
  { ruta: '/vender', nombre: 'Vender', permiso: 'vender' },
  { ruta: '/fragancias', nombre: 'Fragancias', permiso: 'editar_productos', modulo: 'fragancias' },
  { ruta: '/compras', nombre: 'Compras', permiso: 'compras' },
  { ruta: '/informes', nombre: 'Informes', permiso: 'informes' },
  { ruta: '/nomina', nombre: 'Nómina', permiso: 'nomina' },
  { ruta: '/ajustes', nombre: 'Ajustes', permiso: 'ajustes' }
]

/** Sin `modulos`, se asume todo encendido. */
export function puedeVer(ruta: string, permisos: readonly string[], modulos?: Modulos): boolean {
  const s = SECCIONES.find((x) => x.ruta === ruta)
  if (!s) return false
  if (s.modulo && modulos && !modulos[s.modulo]) return false
  return s.permiso === null || permisos.includes(s.permiso)
}

/** Sección con la que abre la app: Vender si se puede; si no, la primera permitida. */
export function rutaInicial(permisos: readonly string[]): string {
  if (permisos.includes('vender')) return '/vender'
  return SECCIONES.find((s) => s.permiso === null || permisos.includes(s.permiso))?.ruta ?? '/panel'
}
