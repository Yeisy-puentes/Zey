// Puente seguro entre la interfaz y el proceso principal: expone window.zey.
import { contextBridge, ipcRenderer } from 'electron'
import type {
  Categoria, ConfiguracionFragancias, DatosAsistente, DatosCobro, DatosEmpresa, DatosMovimiento, DatosProducto, DatosUsuario,
  Esencia, EstadoInicio, Frasco, Informe, Movimiento, OrdenCompra, PeriodoInforme, Producto, Promocion, Proveedor, Respuesta, ResultadoCobro,
  ResumenPanel, Rol, Sesion, SugerenciaPedido, TipoInforme, Usuario, EstadoDrive, CopiaDrive, ProgresoCopia, EstadoActualizacion,
  Empleado, Nomina, PagoNomina, DatosNuevaEmpresa, UsuarioDisponible, VentaDetalle, TipoProducto, Unidad, Margenes,
  DatosFactura, EstadoFactura, FacturaCompra, ResumenFactura, VistaPreviaFactura, DatosPromocion, CotizacionCombo, LineaCobro
} from '../compartido/tipos'
import type { PeriodoNomina } from '../compartido/reglas/nomina'

const pedir = <T>(canal: string, ...args: unknown[]): Promise<Respuesta<T>> => ipcRenderer.invoke(canal, ...args)

/** Escucha un aviso del proceso principal; devuelve cómo dejar de escuchar. */
function escuchar<T>(canal: string, f: (datos: T) => void): () => void {
  const oyente = (_e: unknown, datos: T): void => f(datos)
  ipcRenderer.on(canal, oyente)
  return () => { ipcRenderer.removeListener(canal, oyente) }
}

const api = {
  inicio: {
    estado: () => pedir<EstadoInicio>('inicio:estado')
  },
  sesion: {
    entrar: (empresaId: number, usuario: string, clave: string) => pedir<Sesion>('sesion:entrar', empresaId, usuario, clave),
    salir: () => pedir<void>('sesion:salir'),
    actual: () => pedir<Sesion>('sesion:actual'),
    cambiarEmpresa: (empresaId: number) => pedir<Sesion>('sesion:cambiarEmpresa', empresaId)
  },
  recuperacion: {
    /** Devuelve el código nuevo (el usado deja de servir). */
    usar: (codigo: string, usuario: string, clave: string) => pedir<string>('recuperacion:usar', codigo, usuario, clave),
    estado: () => pedir<{ administrable: boolean; tieneCodigo: boolean }>('recuperacion:estado'),
    generar: () => pedir<string>('recuperacion:generar')
  },
  asistente: {
    datos: () => pedir<{ empresa: DatosEmpresa; categorias: Categoria[] }>('asistente:categorias'),
    completar: (d: DatosAsistente) => pedir<Sesion>('asistente:completar', d)
  },
  empresa: {
    datos: () => pedir<DatosEmpresa>('empresa:datos'),
    guardar: (d: Omit<DatosEmpresa, 'id' | 'logo'>) => pedir<void>('empresa:guardar', d),
    /** Abre el selector de archivos y devuelve el logo nuevo (data URL), o null si se canceló. */
    elegirLogo: () => pedir<string | null>('empresa:elegirLogo')
  },
  configuracion: {
    leer: (clave: string) => pedir<string | null>('configuracion:leer', clave),
    guardar: (clave: string, valor: string) => pedir<void>('configuracion:guardar', clave, valor)
  },
  panel: {
    resumen: () => pedir<ResumenPanel>('panel:resumen')
  },
  categorias: {
    listar: () => pedir<Categoria[]>('categorias:listar'),
    crear: (nombre: string) => pedir<Categoria>('categorias:crear', nombre),
    borrar: (id: number) => pedir<void>('categorias:borrar', id)
  },
  promociones: {
    listar: () => pedir<Promocion[]>('promociones:listar'),
    /** Crea (sin id) o edita una promoción con sus productos y fragancias a preparar. */
    guardar: (p: DatosPromocion) => pedir<Promocion>('promociones:guardar', p),
    quitar: (id: number) => pedir<void>('promociones:quitar', id)
  },
  tipos: {
    listar: () => pedir<TipoProducto[]>('tipos:listar'),
    guardar: (t: { id?: number; nombre: string; unidadId: number | null; seVende: boolean; activo: boolean }) => pedir<TipoProducto>('tipos:guardar', t),
    quitar: (id: number) => pedir<void>('tipos:quitar', id)
  },
  unidades: {
    listar: () => pedir<Unidad[]>('unidades:listar'),
    guardar: (u: { id?: number; nombre: string; abreviatura: string; activo: boolean }) => pedir<Unidad>('unidades:guardar', u),
    quitar: (id: number) => pedir<void>('unidades:quitar', id)
  },
  margenes: {
    leer: () => pedir<Margenes>('margenes:leer'),
    guardar: (m: { general: number; categorias: { id: number; margen: number | null }[] }) => pedir<Margenes>('margenes:guardar', m)
  },
  modulos: {
    fragancias: (encendido: boolean) => pedir<Sesion>('modulos:fragancias', encendido)
  },
  productos: {
    /** 'venta' (por defecto): lo que se vende. 'todos': el catálogo completo. */
    listar: (alcance: 'venta' | 'todos' = 'venta') => pedir<Producto[]>('productos:listar', alcance),
    guardar: (d: DatosProducto) => pedir<Producto>('productos:guardar', d),
    quitar: (id: number) => pedir<void>('productos:quitar', id),
    movimientos: (id: number) => pedir<Movimiento[]>('productos:movimientos', id),
    registrarMovimiento: (d: DatosMovimiento) => pedir<Producto>('productos:movimiento', d)
  },
  fragancias: {
    obtener: () => pedir<ConfiguracionFragancias>('fragancias:obtener'),
    guardarEsencia: (d: Omit<Esencia, 'id'> & { id?: number }) => pedir<void>('fragancias:guardarEsencia', d),
    guardarFrasco: (d: Omit<Frasco, 'id'> & { id?: number }) => pedir<void>('fragancias:guardarFrasco', d),
    guardarPrecio: (tamanoId: number, porcentajeId: number, precio: number) => pedir<void>('fragancias:guardarPrecio', tamanoId, porcentajeId, precio),
    agregarPorcentaje: (valor: number, nombre: string, precios: { tamanoId: number; precio: number }[]) =>
      pedir<void>('fragancias:agregarPorcentaje', valor, nombre, precios),
    agregarTamano: (ml: number, precios: { porcentajeId: number; precio: number }[]) => pedir<void>('fragancias:agregarTamano', ml, precios)
  },
  ventas: {
    cobrar: (d: DatosCobro) => pedir<ResultadoCobro>('ventas:cobrar', d),
    /** Costo, utilidad y qué se descuenta de un combo; `resto` es lo demás de la bandeja (para validar que alcance todo). */
    cotizarCombo: (combo: LineaCobro, resto: LineaCobro[]) => pedir<CotizacionCombo>('ventas:cotizarCombo', combo, resto),
    hoy: () => pedir<VentaDetalle[]>('ventas:hoy'),
    detalle: (id: number) => pedir<VentaDetalle>('ventas:detalle', id),
    anular: (id: number) => pedir<VentaDetalle>('ventas:anular', id)
  },
  roles: {
    listar: () => pedir<Rol[]>('roles:listar'),
    crear: (nombre: string) => pedir<Rol>('roles:crear', nombre),
    cambiarPermiso: (rolId: number, permiso: string, activo: boolean) => pedir<void>('roles:permiso', rolId, permiso, activo)
  },
  usuarios: {
    listar: () => pedir<Usuario[]>('usuarios:listar'),
    crear: (d: DatosUsuario) => pedir<Usuario>('usuarios:crear', d),
    cambiarRol: (id: number, rolId: number) => pedir<void>('usuarios:rol', id, rolId),
    cambiarActivo: (id: number, activo: boolean) => pedir<void>('usuarios:activo', id, activo),
    cambiarClave: (id: number, clave: string) => pedir<void>('usuarios:clave', id, clave),
    disponibles: () => pedir<UsuarioDisponible[]>('usuarios:disponibles'),
    darAcceso: (usuarioId: number, rolId: number) => pedir<Usuario>('usuarios:darAcceso', usuarioId, rolId)
  },
  empresas: {
    crear: (d: DatosNuevaEmpresa) => pedir<number>('empresas:crear', d)
  },
  proveedores: {
    listar: () => pedir<Proveedor[]>('proveedores:listar'),
    guardar: (p: Omit<Proveedor, 'id'> & { id?: number }) => pedir<Proveedor>('proveedores:guardar', p)
  },
  facturas: {
    listar: (filtro: { desde?: string; hasta?: string; proveedorId?: number | null; estado?: EstadoFactura | null } = {}) => pedir<ResumenFactura[]>('facturas:listar', filtro),
    obtener: (id: number) => pedir<FacturaCompra>('facturas:obtener', id),
    /** Crea o corrige un borrador (todavía no toca el inventario). */
    guardar: (d: DatosFactura) => pedir<FacturaCompra>('facturas:guardar', d),
    borrar: (id: number) => pedir<void>('facturas:borrar', id),
    vistaPrevia: (id: number) => pedir<VistaPreviaFactura>('facturas:vistaPrevia', id),
    confirmar: (id: number, precios: { productoId: number; precio: number }[]) => pedir<FacturaCompra>('facturas:confirmar', id, precios),
    anular: (id: number, motivo: string) => pedir<FacturaCompra>('facturas:anular', id, motivo),
    ivaNoDescontable: () => pedir<boolean>('facturas:ivaNoDescontable')
  },
  compras: {
    /** proveedorId null = productos sin proveedor asignado. */
    sugerido: (proveedorId: number | null) => pedir<SugerenciaPedido[]>('compras:sugerido', proveedorId),
    ordenes: () => pedir<OrdenCompra[]>('compras:ordenes'),
    crearOrden: (proveedorId: number, lineas: { productoId: number; cantidad: number }[]) => pedir<OrdenCompra>('compras:crearOrden', proveedorId, lineas),
    avanzar: (id: number) => pedir<OrdenCompra>('compras:avanzar', id),
    /** Pide dónde guardar y devuelve la ruta (o null si se canceló). */
    pdf: (id: number) => pedir<string | null>('compras:pdf', id)
  },
  informes: {
    calcular: (tipo: TipoInforme, periodo: PeriodoInforme) => pedir<Informe>('informes:calcular', tipo, periodo),
    pdf: (tipo: TipoInforme, periodo: PeriodoInforme) => pedir<string | null>('informes:pdf', tipo, periodo),
    excel: (tipo: TipoInforme, periodo: PeriodoInforme) => pedir<string | null>('informes:excel', tipo, periodo),
    /** Excel del mes (Ventas, Compras, Inventario y Utilidad) guardado donde se elija. */
    excelMes: (ano: number, mes: number) => pedir<string | null>('informes:excelMes', ano, mes)
  },
  archivos: {
    mostrarEnCarpeta: (ruta: string) => pedir<void>('archivo:mostrar', ruta)
  },
  drive: {
    estado: () => pedir<EstadoDrive>('drive:estado'),
    copias: () => pedir<CopiaDrive[]>('drive:copias'),
    conectar: () => pedir<string>('drive:conectar'),
    desconectar: () => pedir<void>('drive:desconectar'),
    opcion: (clave: 'drive_frecuencia' | 'drive_contenido' | 'drive_retencion' | 'informe_lunes', valor: string) => pedir<void>('drive:opcion', clave, valor),
    copiar: () => pedir<CopiaDrive[]>('drive:copiar'),
    restaurar: (id: number) => pedir<void>('drive:restaurar', id),
    subirInforme: (tipo: TipoInforme, periodo: PeriodoInforme) => pedir<void>('drive:subirInforme', tipo, periodo),
    excelMes: () => pedir<void>('drive:excelMes'),
    subirOrden: (id: number) => pedir<void>('drive:subirOrden', id),
    /** Avisos de progreso de la copia; devuelve la función para dejar de escuchar. */
    alProgreso: (f: (p: ProgresoCopia) => void) => escuchar('drive:progreso', f),
    /** Aviso cuando cambia el estado (empieza o termina una copia). */
    alCambiar: (f: () => void) => escuchar('drive:estado', f)
  },
  nomina: {
    calcular: (ano: number, mes: number, periodo: PeriodoNomina) => pedir<Nomina>('nomina:calcular', ano, mes, periodo),
    empleados: () => pedir<Empleado[]>('nomina:empleados'),
    guardarEmpleado: (d: Omit<Empleado, 'id' | 'activo'> & { id?: number }) => pedir<Empleado>('nomina:guardarEmpleado', d),
    cambiarActivo: (id: number, activo: boolean) => pedir<void>('nomina:activo', id, activo),
    pagar: (empleadoId: number, ano: number, mes: number, periodo: PeriodoNomina, medio: string) => pedir<Nomina>('nomina:pagar', empleadoId, ano, mes, periodo, medio),
    historial: () => pedir<PagoNomina[]>('nomina:historial'),
    usuarios: () => pedir<{ id: number; nombre: string }[]>('nomina:usuarios'),
    guardarParametros: (p: Nomina['parametros']) => pedir<void>('nomina:parametros', p),
    excel: (ano: number, mes: number, periodo: PeriodoNomina) => pedir<string | null>('nomina:excel', ano, mes, periodo)
  },
  actualizacion: {
    estado: () => pedir<EstadoActualizacion>('actualizacion:estado'),
    buscar: () => pedir<void>('actualizacion:buscar'),
    descargar: () => pedir<void>('actualizacion:descargar'),
    instalar: () => pedir<void>('actualizacion:instalar'),
    alCambiar: (f: (e: EstadoActualizacion) => void) => escuchar('actualizacion:estado', f)
  }
}

export type ApiZey = typeof api

contextBridge.exposeInMainWorld('zey', api)
