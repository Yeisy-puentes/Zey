// Actualizaciones automáticas desde GitHub Releases (electron-updater).
// Zey busca al abrir; si hay una versión nueva, avisa. Descargar e instalar solo ocurre cuando la persona lo pide.
import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { EstadoActualizacion } from '@compartido/tipos'

let estado: EstadoActualizacion = { version: app.getVersion(), estado: 'desactivado' }

function cambiar(nuevo: Partial<EstadoActualizacion>): void {
  estado = { ...estado, ...nuevo }
  for (const v of BrowserWindow.getAllWindows()) v.webContents.send('actualizacion:estado', estado)
}

export const estadoActualizacion = (): EstadoActualizacion => estado

/** Solo funciona en la app instalada (no en `npm run dev`). */
export function iniciarActualizaciones(): void {
  if (!app.isPackaged) {
    cambiar({ estado: 'desactivado', mensaje: 'Las actualizaciones funcionan en la app instalada.' })
    return
  }
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('checking-for-update', () => cambiar({ estado: 'buscando', mensaje: undefined }))
  autoUpdater.on('update-not-available', () => cambiar({ estado: 'al-dia' }))
  autoUpdater.on('update-available', (i) => cambiar({ estado: 'disponible', nueva: i.version }))
  autoUpdater.on('download-progress', (p) => cambiar({ estado: 'descargando', porcentaje: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => cambiar({ estado: 'lista', nueva: i.version, porcentaje: 100 }))
  autoUpdater.on('error', (e) => cambiar({ estado: 'error', mensaje: mensajeError(e) }))
  buscarActualizacion()
}

function mensajeError(e: Error): string {
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::/.test(e.message)) return 'Sin conexión a internet para buscar actualizaciones.'
  if (/signature|code sign|Code signature/i.test(e.message)) return 'Esta copia de Zey no está firmada; descarga la nueva versión desde la página de descargas.'
  if (/\b404\b/.test(e.message)) return 'Todavía no hay versiones publicadas para descargar.'
  return 'No se pudo revisar si hay una versión nueva.'
}

export function buscarActualizacion(): void {
  if (!app.isPackaged) return
  autoUpdater.checkForUpdates().catch((e) => cambiar({ estado: 'error', mensaje: mensajeError(e) }))
}

export function descargarActualizacion(): void {
  if (estado.estado !== 'disponible') return
  cambiar({ estado: 'descargando', porcentaje: 0 })
  autoUpdater.downloadUpdate().catch((e) => cambiar({ estado: 'error', mensaje: mensajeError(e) }))
}

export function instalarActualizacion(): void {
  if (estado.estado === 'lista') autoUpdater.quitAndInstall()
}
