// Salida de emergencia para quien administra y olvidó la contraseña en un computador que todavía no
// tiene código de recuperación (instalaciones anteriores a la 0.5.3).
// Se abre Zey desde la terminal con --crear-codigo-recuperacion y Zey muestra un código nuevo.
// Solo funciona si NO existe ningún código: en cuanto hay uno, esta opción ya no hace nada.
// (Quien puede abrir Zey con esa opción ya tiene acceso a la carpeta de datos de ese computador.)
import { BrowserWindow, clipboard, dialog } from 'electron'
import { obtenerBase } from './db/conexion'
import { necesitaAsistente } from './db/repositorios/autenticacion'
import { crearCodigoRecuperacion, tieneCodigoRecuperacion } from './db/repositorios/recuperacion'

export const OPCION_EMERGENCIA = '--crear-codigo-recuperacion'

export async function atenderEmergencia(argv: string[]): Promise<void> {
  if (!argv.includes(OPCION_EMERGENCIA)) return
  const db = obtenerBase()
  const ventana = BrowserWindow.getAllWindows()[0]
  const avisar = (o: Electron.MessageBoxOptions): Promise<Electron.MessageBoxReturnValue> =>
    ventana ? dialog.showMessageBox(ventana, o) : dialog.showMessageBox(o)

  if (necesitaAsistente(db)) return
  if (tieneCodigoRecuperacion(db)) {
    await avisar({
      type: 'info', title: 'Zey', message: 'Este computador ya tiene un código de recuperación.',
      detail: 'Usa ese código en "Olvidé mi contraseña". Si se perdió, otra persona que administre Zey puede generar uno nuevo en Ajustes · Roles y usuarios.'
    })
    return
  }
  const codigo = crearCodigoRecuperacion(db)
  const r = await avisar({
    type: 'warning', title: 'Zey', buttons: ['Copiar y cerrar', 'Cerrar'], defaultId: 0, noLink: true,
    message: `Código de recuperación:\n\n${codigo}`,
    detail: 'Guárdalo en un lugar seguro: no se vuelve a mostrar. En la pantalla de entrada, toca "Olvidé mi contraseña" → "Usar mi código de recuperación" y ponte una contraseña nueva.'
  })
  if (r.response === 0) clipboard.writeText(codigo)
}
