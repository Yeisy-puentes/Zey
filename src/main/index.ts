// Proceso principal de Zey: crea la ventana y abre la base de datos.
import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { registrarCanales } from './ipc'
import { cerrarBase } from './db/conexion'
import { copiaAlCerrar, iniciarCopiasAutomaticas, necesitaCopiaAlCerrar } from './drive/copias'
import { iniciarActualizaciones } from './actualizaciones'
import { aplicarCandados } from './seguridad'
import { atenderEmergencia } from './emergencia'
import icono from '../../recursos/icono.png?asset'

// Solo en desarrollo (nunca en la app instalada): ZEY_DATOS=/ruta/temporal usa otra carpeta de datos (y otra base) sin tocar la real.
if (!app.isPackaged && process.env['ZEY_DATOS']) app.setPath('userData', process.env['ZEY_DATOS'])

function crearVentana(): void {
  const ventana = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: 'Zey',
    backgroundColor: '#14112B',
    icon: icono,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  ventana.once('ready-to-show', () => ventana.show())

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    ventana.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    ventana.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// Una sola Zey abierta a la vez (dos copias escribiendo la misma base podrían chocar).
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    const v = BrowserWindow.getAllWindows()[0]
    if (v) { if (v.isMinimized()) v.restore(); v.focus() }
    atenderEmergencia(argv).catch(() => {})
  })

  app.whenReady().then(() => {
    if (process.platform === 'darwin') app.dock?.setIcon(icono)
    aplicarCandados()
    registrarCanales()
    crearVentana()
    atenderEmergencia(process.argv).catch(() => {})
    iniciarCopiasAutomaticas()
    iniciarActualizaciones()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) crearVentana()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// Si la copia es "Al cerrar Zey", se hace antes de salir (máximo 30 s). En cualquier otro caso Zey cierra de una vez.
let copiaDeCierreHecha = false
app.on('before-quit', (e) => {
  if (copiaDeCierreHecha || !necesitaCopiaAlCerrar()) return
  e.preventDefault()
  copiaDeCierreHecha = true
  copiaAlCerrar().finally(() => app.quit())
})

app.on('will-quit', () => cerrarBase())
