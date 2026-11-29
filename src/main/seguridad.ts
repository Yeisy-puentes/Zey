// Candados de seguridad de las ventanas: Zey solo muestra sus propias pantallas y solo atiende pedidos de ellas.
import { app, session, shell, type WebContents } from 'electron'
import { join } from 'path'
import { pathToFileURL } from 'url'

/** Dirección de la pantalla de Zey: el servidor de desarrollo o el index.html empaquetado. */
function direccionPropia(): string {
  const dev = !app.isPackaged ? process.env['ELECTRON_RENDERER_URL'] : undefined
  return dev ? new URL(dev).origin : pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

/** ¿La dirección es una pantalla de Zey? (ignora la parte después de # que usan las rutas internas) */
export function esPantallaPropia(url: string | undefined): boolean {
  if (!url) return false
  const propia = direccionPropia()
  if (propia.startsWith('file:')) return url.split('#')[0] === propia
  try {
    return new URL(url).origin === propia
  } catch {
    return false
  }
}

/** Abre en el navegador del sistema solo enlaces https (WhatsApp, Google, GitHub). */
export function abrirEnNavegador(url: string): void {
  try {
    if (new URL(url).protocol === 'https:') shell.openExternal(url)
  } catch { /* dirección no válida: no se abre */ }
}

function protegerContenido(contenido: WebContents): void {
  // Nada de navegar a otra página (por ejemplo, al arrastrar un archivo o un enlace sobre la ventana).
  const bloquear = (e: Electron.Event, url: string): void => { if (!esPantallaPropia(url)) e.preventDefault() }
  contenido.on('will-navigate', bloquear)
  contenido.on('will-redirect', bloquear)
  // Ventanas nuevas: nunca dentro de Zey; los enlaces https se abren en el navegador.
  contenido.setWindowOpenHandler(({ url }) => {
    abrirEnNavegador(url)
    return { action: 'deny' }
  })
  contenido.on('will-attach-webview', (e) => e.preventDefault())
}

/** Se llama una vez al iniciar: aplica los candados a todas las ventanas, incluidas las ocultas para PDF. */
export function aplicarCandados(): void {
  app.on('web-contents-created', (_e, contenido) => protegerContenido(contenido))
  // Zey no usa cámara, micrófono, ubicación, notificaciones ni nada parecido.
  session.defaultSession.setPermissionRequestHandler((_c, _p, responder) => responder(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
}
