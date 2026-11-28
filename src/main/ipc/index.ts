// Canales IPC: la interfaz pide datos al proceso principal, que es el único que toca SQLite.
import { ipcMain } from 'electron'
import type { DatosCobro, DatosMovimiento, DatosProducto, Esencia, Frasco, Respuesta } from '@compartido/tipos'
import { EMPRESA_ACTUAL as E, USUARIO_ACTUAL as U, obtenerBase } from '../db/conexion'
import * as productos from '../db/repositorios/productos'
import * as fragancias from '../db/repositorios/fragancias'
import * as configuracion from '../db/repositorios/configuracion'
import { cobrarVenta } from '../db/repositorios/ventas'

function canal<A extends any[], T>(nombre: string, accion: (...args: A) => T): void {
  ipcMain.handle(nombre, (_evento, ...args: A): Respuesta<T> => {
    try {
      return { ok: true, datos: accion(...args) }
    } catch (error) {
      console.error(`[${nombre}]`, error)
      const mensaje = error instanceof Error ? error.message : String(error)
      // Los errores de restricciones de SQLite se traducen a algo entendible.
      const legible = /CHECK constraint/.test(mensaje)
        ? 'No hay existencias suficientes o hay un valor no permitido.'
        : mensaje
      return { ok: false, error: legible }
    }
  })
}

export function registrarCanales(): void {
  const db = obtenerBase()

  canal('empresa:actual', () => configuracion.obtenerEmpresa(db, E))
  canal('configuracion:leer', (clave: string) => configuracion.leerConfiguracion(db, E, clave))
  canal('configuracion:guardar', (clave: string, valor: string) => configuracion.guardarConfiguracion(db, E, clave, valor))

  canal('categorias:listar', () => productos.listarCategorias(db, E))
  canal('productos:listar', () => productos.listarProductos(db, E))
  canal('productos:guardar', (d: DatosProducto) => productos.guardarProducto(db, E, U, d))
  canal('productos:movimientos', (id: number) => productos.listarMovimientos(db, E, id))
  canal('productos:movimiento', (d: DatosMovimiento) => productos.registrarMovimiento(db, E, U, d))

  canal('fragancias:obtener', () => fragancias.obtenerFragancias(db, E))
  canal('fragancias:guardarEsencia', (d: Omit<Esencia, 'id'> & { id?: number }) => fragancias.guardarEsencia(db, E, d))
  canal('fragancias:guardarFrasco', (d: Omit<Frasco, 'id'> & { id?: number }) => fragancias.guardarFrasco(db, E, d))
  canal('fragancias:guardarPrecio', (t: number, p: number, precio: number) => fragancias.guardarPrecio(db, E, t, p, precio))
  canal('fragancias:agregarPorcentaje', (valor: number, nombre: string, precios: { tamanoId: number; precio: number }[]) => fragancias.agregarPorcentaje(db, E, valor, nombre, precios))
  canal('fragancias:agregarTamano', (ml: number, precios: { porcentajeId: number; precio: number }[]) => fragancias.agregarTamano(db, E, ml, precios))

  canal('ventas:cobrar', (d: DatosCobro) => cobrarVenta(db, E, U, d))
}
