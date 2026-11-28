// Puente seguro entre la interfaz y el proceso principal: expone window.zey.
import { contextBridge, ipcRenderer } from 'electron'
import type {
  Categoria, ConfiguracionFragancias, DatosCobro, DatosMovimiento, DatosProducto, Empresa, Esencia, Frasco,
  Movimiento, Producto, Respuesta, ResultadoCobro
} from '../compartido/tipos'

const pedir = <T>(canal: string, ...args: unknown[]): Promise<Respuesta<T>> => ipcRenderer.invoke(canal, ...args)

const api = {
  empresa: {
    actual: () => pedir<Empresa>('empresa:actual')
  },
  configuracion: {
    leer: (clave: string) => pedir<string | null>('configuracion:leer', clave),
    guardar: (clave: string, valor: string) => pedir<void>('configuracion:guardar', clave, valor)
  },
  categorias: {
    listar: () => pedir<Categoria[]>('categorias:listar')
  },
  productos: {
    listar: () => pedir<Producto[]>('productos:listar'),
    guardar: (d: DatosProducto) => pedir<Producto>('productos:guardar', d),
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
    cobrar: (d: DatosCobro) => pedir<ResultadoCobro>('ventas:cobrar', d)
  }
}

export type ApiZey = typeof api

contextBridge.exposeInMainWorld('zey', api)
