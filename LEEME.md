# Zey

App de escritorio de inventario y ventas (Electron + React + Vite + TypeScript, con SQLite local).

## Para trabajar en el código

```bash
npm install        # instala todo y compila better-sqlite3 para Electron
npm run dev        # abre Zey en modo desarrollo
npm test           # pruebas de reglas de negocio (Vitest)
```

La base de datos se crea sola en la carpeta de datos de la app (en Mac: `~/Library/Application Support/zey/zey.sqlite`).

---

## Copias en Google Drive

Cada cliente conecta **su propia** cuenta de Google desde *Ajustes → Copias en Drive*. Para que el botón "Conectar con Google" funcione, Zey necesita una **app de Google** (una sola, la de quien distribuye Zey). Se crea una vez:

1. Entra a <https://console.cloud.google.com> y crea un proyecto llamado **Zey**.
2. En *APIs y servicios → Biblioteca*, activa **Google Drive API**.
3. En *APIs y servicios → Pantalla de consentimiento de OAuth*:
   - Tipo de usuario: **Externo**.
   - Nombre de la app: **Zey**, correo de soporte y logo (`diseño/assets/logo-zey.png`).
   - Permisos: agrega solo `.../auth/drive.file`, `openid` y `email`. Son permisos **no sensibles**: Zey solo ve los archivos que ella misma crea.
   - Publica la app (*Publicar app → En producción*). Mientras esté "En prueba", solo pueden conectarse los correos que agregues como usuarios de prueba.
4. En *APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth*:
   - Tipo de aplicación: **App de escritorio**. Nombre: Zey.
   - Copia el **ID de cliente** y el **Secreto de cliente**.
5. En la carpeta del proyecto, copia `.env.example` como `.env.local` y pega los dos valores:

   ```
   MAIN_VITE_GOOGLE_CLIENT_ID=123456-abc.apps.googleusercontent.com
   MAIN_VITE_GOOGLE_CLIENT_SECRET=GOCSPX-...
   ```

   `.env.local` **no se sube a GitHub** (está en `.gitignore`). En las apps de escritorio, Google no trata este "secreto" como privado, pero igual es mejor no publicarlo.
6. Vuelve a abrir `npm run dev`: en *Ajustes → Copias en Drive* aparece **Conectar con Google**.

**Qué hace Zey con Drive**

- **Dónde guarda:** crea la carpeta `Zey / <nombre de la empresa>` y sube ahí:
  - la base de datos comprimida (`zey-AAAA-MM-DD-HHMM.sqlite.gz`);
  - un resumen de informes en Excel, según "Qué se sube".
- **Cuándo copia:** cada hora, una vez al día o al cerrar Zey.
- **Cuánto guarda:** borra las copias de más de 30 o 90 días, o ninguna si eliges "Siempre".
- **Restaurar:**
  - Zey descarga la copia elegida, revisa que esté sana y que no sea de una versión más nueva de Zey.
  - Antes de reemplazar, guarda la base actual como `zey-antes-de-restaurar-….sqlite` en la carpeta de datos, por si hay que volver atrás.
  - Luego se reinicia.
- **El permiso de Google:** se guarda cifrado con el llavero del sistema (Keychain en Mac, DPAPI en Windows).

---

## Publicar una versión (instaladores y actualizaciones automáticas)

Los instaladores se arman en GitHub (Mac y Windows) y se publican en **GitHub Releases**. Zey instalada revisa ahí si hay una versión nueva, avisa, y la descarga e instala **solo cuando la persona lo pide**.

### Una sola vez

1. Crea un repositorio en GitHub llamado `zey` y sube el proyecto.
2. En el repositorio, *Settings → Secrets and variables → Actions → New repository secret*, agrega:
   - `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (los mismos de `.env.local`).
3. Si vas a publicar desde tu equipo (no hace falta con GitHub Actions), cambia `owner` en `electron-builder.yml` por tu usuario de GitHub.

### Cada versión nueva

```bash
npm version 0.5.0          # sube el número de versión y crea la etiqueta v0.5.0
git push --follow-tags     # GitHub Actions arma el .dmg y el .exe y los publica
```

El flujo está en `.github/workflows/publicar.yml`: corre las pruebas, compila y publica. Los archivos quedan en la pestaña *Releases* del repositorio.

### Armar un instalador en tu equipo (sin publicar)

```bash
npm run dist:mac    # dist/Zey-<versión>-mac-arm64.dmg y -x64.dmg
npm run dist:win    # en Windows: dist/Zey-<versión>-win-x64.exe
```

El `.exe` se arma mejor en Windows (o con GitHub Actions), porque better-sqlite3 se compila para cada sistema.

### Firma de código (recomendado antes de vender)

Sin firma, Zey funciona, pero:

- **Mac:**
  - Al abrir por primera vez sale "desarrollador no identificado"; se abre con clic derecho → Abrir.
  - Las **actualizaciones automáticas no funcionan** sin firma: en ese caso Zey avisa que hay una versión nueva, pero hay que descargarla desde la página de Releases.
  - Para firmar y notarizar hace falta una cuenta de **Apple Developer** (USD 99 al año). Luego agrega estos secretos y el flujo firma solo:
    - `MAC_CERTIFICADO` (el .p12 en base64) y `MAC_CERTIFICADO_CLAVE`;
    - `APPLE_ID`, `APPLE_CLAVE_APP` y `APPLE_EQUIPO`.
- **Windows:** sale el aviso azul de SmartScreen ("Windows protegió su PC" → Más información → Ejecutar de todas formas). Para quitarlo hace falta un certificado de firma de código.
