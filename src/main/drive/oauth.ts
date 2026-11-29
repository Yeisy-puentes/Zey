// Conexión con la cuenta de Google del cliente (OAuth 2.0 para apps de escritorio, con PKCE y redirección local).
// Se pide solo el permiso drive.file: Zey ve únicamente los archivos que ella misma crea en Drive.
// El token de actualización se guarda cifrado con el llavero del sistema (safeStorage); nunca en texto plano.
import { safeStorage } from 'electron'
import { abrirEnNavegador } from '../seguridad'
import { createHash, randomBytes } from 'crypto'
import { createServer } from 'http'
import type { AddressInfo } from 'net'
import type Database from 'better-sqlite3'
import { guardarConfiguracionInterna, leerConfiguracion } from '../db/repositorios/configuracion'

const CLIENTE_ID = import.meta.env.MAIN_VITE_GOOGLE_CLIENT_ID ?? ''
const CLIENTE_SECRETO = import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET ?? ''
const PERMISOS = 'openid email https://www.googleapis.com/auth/drive.file'
const ESPERA_MAXIMA = 3 * 60 * 1000

/** ¿Esta copia de Zey trae los datos de la app de Google (se ponen al compilar)? */
export const googleConfigurado = (): boolean => !!CLIENTE_ID && !!CLIENTE_SECRETO

const base64url = (b: Buffer): string => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

let tokenAcceso: { valor: string; vence: number } | null = null

export function cuentaConectada(db: Database.Database, E: number): string | null {
  return leerConfiguracion(db, E, 'drive_token') ? leerConfiguracion(db, E, 'drive_correo') ?? 'Cuenta de Google' : null
}

function guardarToken(db: Database.Database, E: number, refresco: string, correo: string): void {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Este equipo no permite guardar la conexión de forma segura.')
  guardarConfiguracionInterna(db, E, 'drive_token', safeStorage.encryptString(refresco).toString('base64'))
  guardarConfiguracionInterna(db, E, 'drive_correo', correo)
}

function leerToken(db: Database.Database, E: number): string | null {
  const cifrado = leerConfiguracion(db, E, 'drive_token')
  if (!cifrado) return null
  try {
    return safeStorage.decryptString(Buffer.from(cifrado, 'base64'))
  } catch {
    return null
  }
}

async function pedirToken(parametros: Record<string, string>): Promise<{ access_token: string; expires_in: number; refresh_token?: string; id_token?: string }> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENTE_ID, client_secret: CLIENTE_SECRETO, ...parametros })
  })
  const datos = await r.json() as Record<string, unknown>
  if (!r.ok) {
    const e = new Error(datos.error === 'invalid_grant' ? 'Google pidió volver a conectar la cuenta.' : 'Google no aceptó la conexión. Intenta de nuevo.')
    ;(e as Error & { codigo?: unknown }).codigo = datos.error
    throw e
  }
  return datos as { access_token: string; expires_in: number; refresh_token?: string; id_token?: string }
}

/** Abre el navegador para que el cliente entre con su cuenta de Google y autorice a Zey. */
export async function conectarGoogle(db: Database.Database, E: number): Promise<string> {
  if (!googleConfigurado()) throw new Error('Esta copia de Zey no trae configurada la conexión con Google (ver LEEME).')
  const verificador = base64url(randomBytes(32))
  const reto = base64url(createHash('sha256').update(verificador).digest())
  const estado = base64url(randomBytes(16))

  const { codigo, redireccion } = await new Promise<{ codigo: string; redireccion: string }>((resolver, rechazar) => {
    const servidor = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname !== '/') { res.writeHead(404).end(); return }
      const ok = url.searchParams.get('state') === estado && url.searchParams.get('code')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><meta charset="utf-8"><title>Zey</title><body style="font-family:system-ui;background:#14112B;color:#fff;display:grid;place-items:center;height:100vh;margin:0">
        <div style="text-align:center"><h1>${ok ? 'Listo' : 'No se pudo conectar'}</h1><p>${ok ? 'Ya puedes cerrar esta pestaña y volver a Zey.' : 'Vuelve a Zey e intenta de nuevo.'}</p></div></body>`)
      clearTimeout(reloj)
      servidor.close()
      if (ok) resolver({ codigo: url.searchParams.get('code')!, redireccion: `http://127.0.0.1:${(servidor.address() as AddressInfo | null)?.port ?? puerto}` })
      else rechazar(new Error(url.searchParams.get('error') === 'access_denied' ? 'No se dio permiso en Google.' : 'La respuesta de Google no era válida.'))
    })
    let puerto = 0
    const reloj = setTimeout(() => { servidor.close(); rechazar(new Error('Pasaron 3 minutos sin respuesta de Google. Intenta de nuevo.')) }, ESPERA_MAXIMA)
    servidor.listen(0, '127.0.0.1', () => {
      puerto = (servidor.address() as AddressInfo).port
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
      url.search = new URLSearchParams({
        client_id: CLIENTE_ID, redirect_uri: `http://127.0.0.1:${puerto}`, response_type: 'code', scope: PERMISOS,
        code_challenge: reto, code_challenge_method: 'S256', state: estado, access_type: 'offline', prompt: 'consent'
      }).toString()
      abrirEnNavegador(url.toString())
    })
  })

  const t = await pedirToken({ code: codigo, redirect_uri: redireccion, grant_type: 'authorization_code', code_verifier: verificador })
  if (!t.refresh_token) throw new Error('Google no entregó el permiso permanente. Intenta conectar de nuevo.')
  const correo = t.id_token ? (JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64').toString('utf8')).email as string) : 'Cuenta de Google'
  guardarToken(db, E, t.refresh_token, correo)
  tokenAcceso = { valor: t.access_token, vence: Date.now() + (t.expires_in - 60) * 1000 }
  return correo
}

/** Token de acceso vigente (se renueva solo con el token guardado). */
export async function tokenDeAcceso(db: Database.Database, E: number): Promise<string> {
  if (tokenAcceso && tokenAcceso.vence > Date.now()) return tokenAcceso.valor
  const refresco = leerToken(db, E)
  if (!refresco) throw new Error('Conecta tu cuenta de Google en Ajustes · Copias en Drive.')
  try {
    const t = await pedirToken({ refresh_token: refresco, grant_type: 'refresh_token' })
    tokenAcceso = { valor: t.access_token, vence: Date.now() + (t.expires_in - 60) * 1000 }
    return t.access_token
  } catch (e) {
    // Si Google revocó el permiso, se olvida la conexión para pedirla de nuevo.
    if ((e as { codigo?: unknown }).codigo === 'invalid_grant') desconectarGoogle(db, E, false)
    throw e
  }
}

export function desconectarGoogle(db: Database.Database, E: number, revocar = true): void {
  const refresco = leerToken(db, E)
  if (revocar && refresco) {
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresco)}`, { method: 'POST' }).catch(() => {})
  }
  tokenAcceso = null
  for (const clave of ['drive_token', 'drive_correo', 'drive_carpeta', 'drive_carpeta_raiz']) guardarConfiguracionInterna(db, E, clave, null)
}
