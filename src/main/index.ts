// Proceso principal de Zey: crea la ventana y abre la base de datos.
import { app, BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { registrarCanales } from './ipc'
import { cerrarBase } from './db/conexion'
import icono from '../../recursos/icono.png?asset'

// Para pruebas: ZEY_DATOS=/ruta/temporal usa otra carpeta de datos (y otra base) sin tocar la real.
if (process.env['ZEY_DATOS']) app.setPath('userData', process.env['ZEY_DATOS'])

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

  // Los enlaces externos se abren en el navegador, nunca dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    ventana.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    ventana.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.setIcon(icono)
  registrarCanales()
  crearVentana()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) crearVentana()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => cerrarBase())
