// Canales IPC: la interfaz pide datos al proceso principal, que es el único que toca SQLite.
// Cada canal revisa aquí la sesión y el permiso; ocultar un botón en la pantalla no basta.
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { esPantallaPropia } from '../seguridad'
import { LimiteDeIntentos } from '../intentos'

const limite = new LimiteDeIntentos()
import type Database from 'better-sqlite3'
import type {
  DatosAsistente, DatosCobro, DatosEmpresa, DatosMovimiento, DatosProducto, DatosUsuario, Esencia, Frasco, PeriodoInforme,
  Proveedor, Respuesta, Sesion, TipoInforme, Empleado, DatosNuevaEmpresa, DatosFactura, DatosPromocion, LineaCobro
} from '@compartido/tipos'
import type { Permiso } from '@compartido/permisos'
import { obtenerBase } from '../db/conexion'
import { exigirSesion, fijarSesion } from '../sesion'
import * as productos from '../db/repositorios/productos'
import * as fragancias from '../db/repositorios/fragancias'
import * as configuracion from '../db/repositorios/configuracion'
import * as empresa from '../db/repositorios/empresa'
import * as auth from '../db/repositorios/autenticacion'
import * as usuarios from '../db/repositorios/usuarios'
import * as recuperacion from '../db/repositorios/recuperacion'
import * as catalogo from '../db/repositorios/catalogo'
import * as inventario from '../db/repositorios/inventario'
import { resumenPanel } from '../db/repositorios/panel'
import * as compras from '../db/repositorios/compras'
import * as facturas from '../db/repositorios/facturas'
import { calcularInforme, tablasDelMes } from '../db/repositorios/informes'
import { excelMesAArchivo, informeAExcel, informeAPdf, informeExcelDatos, mostrarEnCarpeta, nominaAExcel, ordenAPdf, ordenPdfDatos } from '../exportar'
import * as nomina from '../db/repositorios/nomina'
import type { PeriodoNomina } from '@compartido/reglas/nomina'
import { conectarGoogle, desconectarGoogle } from '../drive/oauth'
import { actualizarExcelMes, empresaDrive, estadoDrive, hacerCopia, iniciarCopiasAutomaticas, listarCopias, restaurarCopia, subirSuelto } from '../drive/copias'
import { buscarActualizacion, descargarActualizacion, estadoActualizacion, instalarActualizacion } from '../actualizaciones'
import { colorInforme } from '@compartido/informes'
import { cobrarVenta } from '../db/repositorios/ventas'
import * as ventas from '../db/repositorios/ventas'

/** Solo se atienden pedidos que vienen de una pantalla de Zey (no de una página externa). */
function exigirPantallaPropia(e: IpcMainInvokeEvent): void {
  if (!esPantallaPropia(e.senderFrame?.url)) throw new Error('Pedido no permitido.')
}

/** Contexto de cada llamada: base, empresa y usuario de la sesión. */
interface Ctx { db: Database.Database; E: number; U: number; sesion: Sesion }

type Acceso = 'publico' | 'sesion' | Permiso | Permiso[]

function responder<T>(nombre: string, accion: () => T): Respuesta<T> {
  try {
    return { ok: true, datos: accion() }
  } catch (error) {
    console.error(`[${nombre}]`, error)
    const mensaje = error instanceof Error ? error.message : String(error)
    // Los errores de restricciones de SQLite se traducen a algo entendible.
    const legible = /CHECK constraint/.test(mensaje)
      ? 'No hay existencias suficientes o hay un valor no permitido.'
      : /UNIQUE constraint/.test(mensaje) ? 'Ese dato ya existe.' : mensaje
    return { ok: false, error: legible }
  }
}

function contexto(db: Database.Database, acceso: Exclude<Acceso, 'publico'>): Ctx {
  const sesion = exigirSesion()
  if (acceso !== 'sesion') {
    const pedidos = Array.isArray(acceso) ? acceso : [acceso]
    if (!pedidos.some((p) => sesion.permisos.includes(p))) throw new Error('Tu rol no tiene permiso para hacer esto.')
  }
  return { db, E: sesion.empresa.id, U: sesion.usuario.id, sesion }
}

export function registrarCanales(): void {
  const db = obtenerBase()

  /** Canal con sesión y permiso. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const canal = <A extends any[], T>(nombre: string, acceso: Exclude<Acceso, 'publico'>, accion: (c: Ctx, ...args: A) => T): void => {
    ipcMain.handle(nombre, (e, ...args: A) => responder(nombre, () => { exigirPantallaPropia(e); return accion(contexto(db, acceso), ...args) }))
  }
  /** Canal disponible antes de iniciar sesión. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const publico = <A extends any[], T>(nombre: string, accion: (...args: A) => T): void => {
    ipcMain.handle(nombre, (e, ...args: A) => responder(nombre, () => { exigirPantallaPropia(e); return accion(...args) }))
  }

  // ── Inicio de sesión y primer uso ──
  publico('inicio:estado', () => auth.estadoInicio(db))
  publico('sesion:entrar', (empresaId: number, usuario: string, clave: string) => {
    limite.revisar(empresaId, usuario)
    let s: Sesion
    try {
      s = auth.iniciarSesion(db, empresaId, usuario, clave)
    } catch (e) {
      limite.fallo(empresaId, usuario)
      throw e
    }
    limite.exito(empresaId, usuario)
    fijarSesion(s)
    return s
  })
  publico('sesion:salir', () => { fijarSesion(null) })
  // Código de recuperación: quien administra todas las empresas se pone una contraseña nueva si la olvidó.
  publico('recuperacion:usar', (codigo: string, usuario: string, clave: string) => {
    limite.revisar(0, 'recuperacion')
    try {
      const nuevo = recuperacion.recuperarConCodigo(db, codigo, usuario, clave)
      limite.exito(0, 'recuperacion')
      return nuevo
    } catch (e) {
      limite.fallo(0, 'recuperacion')
      throw e
    }
  })
  canal('recuperacion:estado', 'sesion', (c) => ({
    administrable: usuarios.esAdministradorGeneral(c.db, c.U),
    tieneCodigo: recuperacion.tieneCodigoRecuperacion(c.db)
  }))
  canal('recuperacion:generar', 'ajustes', (c) => {
    if (!usuarios.esAdministradorGeneral(c.db, c.U)) throw new Error('Solo quien administra todas las empresas puede generar el código de recuperación.')
    return recuperacion.crearCodigoRecuperacion(c.db)
  })
  publico('asistente:completar', (d: DatosAsistente) => {
    const s = auth.completarAsistente(db, d)
    fijarSesion(s)
    return s
  })
  publico('asistente:categorias', () => {
    if (!auth.necesitaAsistente(db)) throw new Error('Zey ya está configurada.')
    const primera = (db.prepare('SELECT id FROM empresas ORDER BY id LIMIT 1').get() as { id: number }).id
    return { empresa: empresa.obtenerDatosEmpresa(db, primera), categorias: productos.listarCategorias(db, primera) }
  })

  // El logo se puede elegir en el asistente (antes de que exista un usuario) o en Ajustes.
  ipcMain.handle('empresa:elegirLogo', async (e) => {
    let empresaId: number
    try {
      exigirPantallaPropia(e)
      empresaId = auth.necesitaAsistente(db)
        ? (db.prepare('SELECT id FROM empresas ORDER BY id LIMIT 1').get() as { id: number }).id
        : contexto(db, 'ajustes').E
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
    const ventana = BrowserWindow.fromWebContents(e.sender)
    const opciones = { title: 'Elige el logo de la empresa', properties: ['openFile' as const], filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg'] }] }
    const r = ventana ? await dialog.showOpenDialog(ventana, opciones) : await dialog.showOpenDialog(opciones)
    if (r.canceled || !r.filePaths[0]) return { ok: true, datos: null }
    return responder('empresa:elegirLogo', () => empresa.guardarLogo(db, empresaId, r.filePaths[0]))
  })

  // ── Empresa y configuración ──
  canal('empresa:datos', 'sesion', (c) => empresa.obtenerDatosEmpresa(c.db, c.E))
  canal('empresa:guardar', 'ajustes', (c, d: Omit<DatosEmpresa, 'id' | 'logo'>) => {
    empresa.guardarDatosEmpresa(c.db, c.E, d)
    // El nombre nuevo se ve de inmediato en el encabezado y en el selector de empresas.
    fijarSesion(auth.cargarSesion(c.db, c.U, c.E))
  })
  canal('configuracion:leer', 'sesion', (c, clave: string) => configuracion.leerConfiguracion(c.db, c.E, clave))
  canal('configuracion:guardar', 'ajustes', (c, clave: string, valor: string) => configuracion.guardarConfiguracion(c.db, c.E, clave, valor))

  // ── Panel ──
  canal('panel:resumen', 'sesion', (c) => resumenPanel(c.db, c.E))

  // ── Catálogo ──
  canal('categorias:listar', 'sesion', (c) => productos.listarCategorias(c.db, c.E))
  canal('categorias:crear', 'ajustes', (c, nombre: string) => catalogo.crearCategoria(c.db, c.E, nombre))
  canal('categorias:borrar', 'ajustes', (c, id: number) => catalogo.borrarCategoria(c.db, c.E, id))
  canal('promociones:listar', 'sesion', (c) => catalogo.listarPromociones(c.db, c.E))
  canal('promociones:guardar', 'ajustes', (c, p: DatosPromocion) => catalogo.guardarPromocion(c.db, c.E, p))
  canal('promociones:quitar', 'ajustes', (c, id: number) => catalogo.quitarPromocion(c.db, c.E, id))

  // ── Tipos de producto, unidades, márgenes y módulos ──
  canal('tipos:listar', 'sesion', (c) => inventario.listarTipos(c.db, c.E))
  canal('tipos:guardar', 'ajustes', (c, t: Parameters<typeof inventario.guardarTipo>[2]) => inventario.guardarTipo(c.db, c.E, t))
  canal('tipos:quitar', 'ajustes', (c, id: number) => inventario.quitarTipo(c.db, c.E, id))
  canal('unidades:listar', 'sesion', (c) => inventario.listarUnidades(c.db, c.E))
  canal('unidades:guardar', 'ajustes', (c, u: Parameters<typeof inventario.guardarUnidad>[2]) => inventario.guardarUnidad(c.db, c.E, u))
  canal('unidades:quitar', 'ajustes', (c, id: number) => inventario.quitarUnidad(c.db, c.E, id))
  canal('margenes:leer', 'sesion', (c) => inventario.leerMargenes(c.db, c.E))
  canal('margenes:guardar', 'ajustes', (c, m: Parameters<typeof inventario.guardarMargenes>[2]) => inventario.guardarMargenes(c.db, c.E, m))
  canal('modulos:fragancias', 'ajustes', (c, encendido: boolean) => {
    inventario.cambiarModuloFragancias(c.db, c.E, !!encendido)
    // El menú y Vender cambian de inmediato.
    const s = auth.cargarSesion(c.db, c.U, c.E)
    fijarSesion(s)
    return s
  })

  canal('productos:listar', ['ver_productos', 'vender', 'ajustes', 'compras'], (c, alcance?: 'venta' | 'todos') =>
    productos.listarProductos(c.db, c.E, alcance === 'todos' ? 'todos' : 'venta'))
  canal('productos:guardar', ['editar_productos', 'ajustes'], (c, d: DatosProducto) => productos.guardarProducto(c.db, c.E, c.U, d))
  canal('productos:quitar', ['editar_productos', 'ajustes'], (c, id: number) => productos.quitarProducto(c.db, c.E, id))
  canal('productos:movimientos', ['ver_productos', 'editar_productos'], (c, id: number) => productos.listarMovimientos(c.db, c.E, id))
  canal('productos:movimiento', 'editar_productos', (c, d: DatosMovimiento) => productos.registrarMovimiento(c.db, c.E, c.U, d))

  // ── Fragancias ──
  // Solo con el módulo de Fragancias encendido en la empresa.
  canal('fragancias:obtener', ['preparar_fragancias', 'editar_productos', 'vender'], (c) => { inventario.exigirFragancias(c.db, c.E); return fragancias.obtenerFragancias(c.db, c.E) })
  canal('fragancias:guardarEsencia', 'editar_productos', (c, d: Omit<Esencia, 'id'> & { id?: number }) => { inventario.exigirFragancias(c.db, c.E); return fragancias.guardarEsencia(c.db, c.E, c.U, d) })
  canal('fragancias:guardarFrasco', 'editar_productos', (c, d: Omit<Frasco, 'id'> & { id?: number }) => { inventario.exigirFragancias(c.db, c.E); return fragancias.guardarFrasco(c.db, c.E, c.U, d) })
  canal('fragancias:guardarPrecio', 'editar_productos', (c, t: number, p: number, precio: number) => { inventario.exigirFragancias(c.db, c.E); return fragancias.guardarPrecio(c.db, c.E, t, p, precio) })
  canal('fragancias:agregarPorcentaje', 'editar_productos', (c, valor: number, nombre: string, precios: { tamanoId: number; precio: number }[]) => { inventario.exigirFragancias(c.db, c.E); return fragancias.agregarPorcentaje(c.db, c.E, valor, nombre, precios) })
  canal('fragancias:agregarTamano', 'editar_productos', (c, ml: number, precios: { porcentajeId: number; precio: number }[]) => { inventario.exigirFragancias(c.db, c.E); return fragancias.agregarTamano(c.db, c.E, ml, precios) })

  // ── Ventas ──
  canal('ventas:cobrar', 'vender', (c, d: DatosCobro) => {
    const preparaFragancias = d.lineas.some((l) => l.tipo === 'fragancia' || (l.tipo === 'combo' && Array.isArray(l.fragancias) && l.fragancias.length > 0))
    if (preparaFragancias && !c.sesion.permisos.includes('preparar_fragancias')) {
      throw new Error('Tu rol no tiene permiso para preparar fragancias.')
    }
    if (d.lineas.some((l) => l.tipo === 'fragancia')) inventario.exigirFragancias(c.db, c.E)
    return cobrarVenta(c.db, c.E, c.U, d)
  })

  canal('ventas:cotizarCombo', 'vender', (c, combo: LineaCobro, resto: LineaCobro[]) => ventas.cotizarCombo(c.db, c.E, combo, resto))
  canal('ventas:hoy', ['vender', 'anular_ventas'], (c) => ventas.ventasDeHoy(c.db, c.E))
  canal('ventas:detalle', ['vender', 'anular_ventas'], (c, id: number) => ventas.obtenerVenta(c.db, c.E, id))
  canal('ventas:anular', 'anular_ventas', (c, id: number) => ventas.anularVenta(c.db, c.E, c.U, id))

  // ── Roles y usuarios ──
  canal('roles:listar', 'ajustes', (c) => usuarios.listarRoles(c.db, c.E))
  canal('roles:crear', 'ajustes', (c, nombre: string) => usuarios.crearRol(c.db, c.E, nombre))
  canal('roles:permiso', 'ajustes', (c, rolId: number, permiso: string, activo: boolean) => {
    usuarios.cambiarPermiso(c.db, c.E, rolId, permiso, activo)
    refrescarSesion(c)
  })
  canal('usuarios:listar', 'ajustes', (c) => usuarios.listarUsuarios(c.db, c.E))
  canal('usuarios:crear', 'ajustes', (c, d: DatosUsuario) => usuarios.crearUsuario(c.db, c.E, d))
  canal('usuarios:rol', 'ajustes', (c, id: number, rolId: number) => {
    usuarios.cambiarRolUsuario(c.db, c.E, id, rolId)
    refrescarSesion(c)
  })
  canal('usuarios:activo', 'ajustes', (c, id: number, activo: boolean) => usuarios.cambiarActivoUsuario(c.db, c.E, id, activo, c.U))
  canal('usuarios:clave', 'ajustes', (c, id: number, clave: string) => usuarios.cambiarClaveUsuario(c.db, c.E, c.U, id, clave))
  canal('usuarios:disponibles', 'ajustes', (c) => usuarios.usuariosDisponibles(c.db, c.E, c.U))
  canal('usuarios:darAcceso', 'ajustes', (c, usuarioId: number, rolId: number) => usuarios.darAcceso(c.db, c.E, c.U, usuarioId, rolId))
  canal('sesion:actual', 'sesion', (c) => c.sesion)

  // ── Multiempresa ──
  /** Cambia a otra empresa a la que la persona tiene acceso (sin volver a pedir la contraseña). */
  canal('sesion:cambiarEmpresa', 'sesion', (c, empresaId: number) => {
    const s = auth.cargarSesion(c.db, c.U, empresaId)
    fijarSesion(s)
    return s
  })
  canal('empresas:crear', 'ajustes', (c, d: DatosNuevaEmpresa) => {
    const id = empresa.crearEmpresa(c.db, c.E, c.U, d)
    // Se actualiza la lista de empresas de la sesión (sigue en la empresa actual hasta que la persona cambie).
    fijarSesion(auth.cargarSesion(c.db, c.U, c.E))
    return id
  })

  // ── Compras y proveedores ──
  canal('proveedores:listar', ['compras', 'editar_productos'], (c) => compras.listarProveedores(c.db, c.E))
  canal('proveedores:guardar', 'compras', (c, p: Omit<Proveedor, 'id'> & { id?: number }) => compras.guardarProveedor(c.db, c.E, p))
  canal('compras:sugerido', 'compras', (c, proveedorId: number | null) => compras.pedidoSugerido(c.db, c.E, proveedorId))
  canal('compras:ordenes', 'compras', (c) => compras.listarOrdenes(c.db, c.E))
  canal('compras:crearOrden', 'compras', (c, proveedorId: number, lineas: { productoId: number; cantidad: number }[]) => compras.crearOrden(c.db, c.E, proveedorId, lineas))
  canal('compras:avanzar', 'compras', (c, id: number) => compras.avanzarOrden(c.db, c.E, c.U, id))
  // Facturas de compra
  canal('facturas:listar', 'compras', (c, filtro?: Parameters<typeof facturas.listarFacturas>[2]) => facturas.listarFacturas(c.db, c.E, filtro ?? {}))
  canal('facturas:obtener', 'compras', (c, id: number) => facturas.obtenerFactura(c.db, c.E, id))
  canal('facturas:guardar', 'compras', (c, d: DatosFactura) => facturas.guardarBorrador(c.db, c.E, c.U, d))
  canal('facturas:borrar', 'compras', (c, id: number) => facturas.borrarBorrador(c.db, c.E, id))
  canal('facturas:vistaPrevia', 'compras', (c, id: number) => facturas.vistaPrevia(c.db, c.E, id))
  canal('facturas:confirmar', 'compras', (c, id: number, precios: { productoId: number; precio: number }[]) => facturas.confirmarFactura(c.db, c.E, c.U, id, Array.isArray(precios) ? precios : []))
  canal('facturas:anular', 'compras', (c, id: number, motivo: string) => facturas.anularFactura(c.db, c.E, c.U, id, motivo))
  canal('facturas:ivaNoDescontable', 'compras', (c) => facturas.ivaNoDescontable(c.db, c.E))
  canalAsync('compras:pdf', 'compras', (c, v, id: number) => ordenAPdf(v, compras.obtenerOrden(c.db, c.E, id), empresa.obtenerDatosEmpresa(c.db, c.E)))

  // ── Informes ──
  canal('informes:calcular', 'informes', (c, tipo: TipoInforme, periodo: PeriodoInforme) => calcularInforme(c.db, c.E, tipo, periodo))
  canalAsync('informes:pdf', 'informes', (c, v, tipo: TipoInforme, periodo: PeriodoInforme) =>
    informeAPdf(v, calcularInforme(c.db, c.E, tipo, periodo), empresa.obtenerDatosEmpresa(c.db, c.E), colorInforme(tipo)))
  canalAsync('informes:excel', 'informes', (c, v, tipo: TipoInforme, periodo: PeriodoInforme) =>
    informeAExcel(v, calcularInforme(c.db, c.E, tipo, periodo), empresa.obtenerDatosEmpresa(c.db, c.E)))
  canalAsync('informes:excelMes', 'informes', (c, v, ano: number, mes: number) => {
    if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12 || ano < 2000 || ano > 2100) throw new Error('Ese mes no es válido.')
    return excelMesAArchivo(v, tablasDelMes(c.db, c.E, ano, mes), empresa.obtenerDatosEmpresa(c.db, c.E), ano, mes)
  })
  canal('archivo:mostrar', ['informes', 'compras', 'nomina'], (_c, ruta: string) => mostrarEnCarpeta(ruta))

  // ── Copias en Google Drive ──
  canal('drive:estado', 'sesion', (c) => ({ ...estadoDrive(c.db), administrable: usuarios.esAdministradorGeneral(c.db, c.U) }))
  canal('drive:copias', 'ajustes', (c) => listarCopias(c.db))
  canalAsync('drive:conectar', 'ajustes', async (c) => {
    exigirAdministradorGeneral(c)
    const correo = await conectarGoogle(c.db, empresaDrive(c.db))
    iniciarCopiasAutomaticas()
    return correo
  })
  canal('drive:desconectar', 'ajustes', (c) => { exigirAdministradorGeneral(c); desconectarGoogle(c.db, empresaDrive(c.db)) })
  canal('drive:opcion', 'ajustes', (c, clave: string, valor: string) => {
    exigirAdministradorGeneral(c)
    const permitidos: Record<string, string[]> = {
      drive_frecuencia: ['hora', 'cierre', 'diaria'], drive_contenido: ['todo', 'base', 'informes'],
      drive_retencion: ['30', '90', 'siempre'], informe_lunes: ['0', '1']
    }
    if (!permitidos[clave]?.includes(valor)) throw new Error('Esa opción no es válida.')
    configuracion.guardarConfiguracion(c.db, empresaDrive(c.db), clave, valor)
  })
  canalAsync('drive:copiar', 'ajustes', (c) => { exigirAdministradorGeneral(c); return hacerCopia('manual') })
  canalAsync('drive:restaurar', 'ajustes', (c, _v, id: number) => { exigirAdministradorGeneral(c); return restaurarCopia(id) })
  canalAsync('drive:excelMes', 'ajustes', () => actualizarExcelMes())
  canalAsync('drive:subirInforme', 'informes', async (c, _v, tipo: TipoInforme, periodo: PeriodoInforme) => {
    const inf = calcularInforme(c.db, c.E, tipo, periodo)
    await subirSuelto(`Informe ${inf.titulo} ${inf.rango}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', await informeExcelDatos(inf, empresa.obtenerDatosEmpresa(c.db, c.E)))
  })
  canalAsync('drive:subirOrden', 'compras', async (c, _v, id: number) => {
    const o = compras.obtenerOrden(c.db, c.E, id)
    await subirSuelto(`Orden de compra ${o.codigo} ${o.proveedor}.pdf`, 'application/pdf', await ordenPdfDatos(o, empresa.obtenerDatosEmpresa(c.db, c.E)))
  })

  // ── Nómina ──
  canal('nomina:calcular', 'nomina', (c, ano: number, mes: number, periodo: PeriodoNomina) => nomina.calcularNomina(c.db, c.E, ano, mes, periodo))
  canal('nomina:empleados', 'nomina', (c) => nomina.listarEmpleados(c.db, c.E))
  canal('nomina:guardarEmpleado', 'nomina', (c, d: Omit<Empleado, 'id' | 'activo'> & { id?: number }) => nomina.guardarEmpleado(c.db, c.E, d))
  canal('nomina:activo', 'nomina', (c, id: number, activo: boolean) => nomina.cambiarActivoEmpleado(c.db, c.E, id, activo))
  canal('nomina:pagar', 'nomina', (c, empleadoId: number, ano: number, mes: number, periodo: PeriodoNomina, medio: string) =>
    nomina.registrarPago(c.db, c.E, c.U, empleadoId, ano, mes, periodo, medio))
  canal('nomina:historial', 'nomina', (c) => nomina.historialPagos(c.db, c.E))
  canal('nomina:usuarios', 'nomina', (c) => usuarios.listarUsuarios(c.db, c.E).filter((u) => u.activo).map((u) => ({ id: u.id, nombre: u.nombre })))
  canal('nomina:parametros', 'nomina', (c, p: { saludPct: number; pensionPct: number; auxilioMensual: number; topeAuxilio: number }) => {
    const pct = (v: number): boolean => Number.isFinite(v) && v >= 0 && v <= 30
    const pesos = (v: number): boolean => Number.isInteger(v) && v >= 0 && v <= 100_000_000
    if (!pct(p.saludPct) || !pct(p.pensionPct)) throw new Error('Los porcentajes deben estar entre 0 y 30.')
    if (!pesos(p.auxilioMensual) || !pesos(p.topeAuxilio)) throw new Error('El auxilio y el tope deben ser valores en pesos sin negativos.')
    configuracion.guardarConfiguracion(c.db, c.E, 'nomina_salud_pct', String(p.saludPct))
    configuracion.guardarConfiguracion(c.db, c.E, 'nomina_pension_pct', String(p.pensionPct))
    configuracion.guardarConfiguracion(c.db, c.E, 'nomina_auxilio', String(p.auxilioMensual))
    configuracion.guardarConfiguracion(c.db, c.E, 'nomina_tope_auxilio', String(p.topeAuxilio))
  })
  canalAsync('nomina:excel', 'nomina', (c, v, ano: number, mes: number, periodo: PeriodoNomina) =>
    nominaAExcel(v, nomina.calcularNomina(c.db, c.E, ano, mes, periodo), empresa.obtenerDatosEmpresa(c.db, c.E)))

  // ── Actualizaciones ──
  canal('actualizacion:estado', 'sesion', () => estadoActualizacion())
  canal('actualizacion:buscar', 'sesion', () => buscarActualizacion())
  canal('actualizacion:descargar', 'sesion', () => descargarActualizacion())
  canal('actualizacion:instalar', 'sesion', () => instalarActualizacion())
}

/** Canal asíncrono con sesión y permiso (para los que abren "Guardar como" o generan archivos). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function canalAsync<A extends any[], T>(nombre: string, acceso: Permiso | Permiso[], accion: (c: Ctx, v: BrowserWindow | null, ...args: A) => Promise<T>): void {
  ipcMain.handle(nombre, async (e, ...args: A): Promise<Respuesta<T>> => {
    try {
      exigirPantallaPropia(e)
      const c = contexto(obtenerBase(), acceso)
      return { ok: true, datos: await accion(c, BrowserWindow.fromWebContents(e.sender), ...args) }
    } catch (error) {
      console.error(`[${nombre}]`, error)
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
}

/** La copia en Drive incluye todas las empresas: conectarla, copiar o restaurar exige administrar todas. */
function exigirAdministradorGeneral(c: Ctx): void {
  if (!usuarios.esAdministradorGeneral(c.db, c.U)) throw new Error('Las copias incluyen todas las empresas: solo quien administra todas puede manejarlas.')
}

/** Si cambian los permisos del propio rol, la sesión se actualiza al momento. */
function refrescarSesion(c: Ctx): void {
  fijarSesion(auth.cargarSesion(c.db, c.U, c.E))
}
