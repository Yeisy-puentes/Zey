# Zey

App de escritorio de inventario y ventas (Electron + React + Vite + TypeScript, con SQLite local).

## Instalar Zey en un computador

1. Descarga el instalador de la última versión en <https://github.com/Yeisy-puentes/Zey/releases/latest>:
   - **Windows:** `Zey-<versión>-win-x64.exe`
   - **Mac con chip Apple (M1 en adelante):** `Zey-<versión>-mac-arm64.dmg`
   - **Mac con Intel:** `Zey-<versión>-mac-x64.dmg` (si no sabes cuál es: menú Apple → Acerca de esta Mac → "Chip" o "Procesador").
2. Instálalo:
   - **Windows:** abre el `.exe`. Si aparece "Windows protegió su PC", elige *Más información → Ejecutar de todas formas* (pasa mientras Zey no tenga certificado de firma).
   - **Mac:** abre el `.dmg` y arrastra Zey a *Aplicaciones*. La primera vez, abre Zey con **clic derecho → Abrir → Abrir** (pasa mientras Zey no esté firmada por Apple).
3. La primera vez, Zey pide:
   - Nombre y tipo de la empresa y el logo (opcional).
   - **Cómo empezar:** *Desde cero* (lo normal en un negocio real) o *Con datos de ejemplo* (para conocer Zey).
   - Las categorías, el usuario y la contraseña de quien administra, y el tema.
4. Después:
   - *Ajustes → Empresa:* NIT, dirección, teléfono, mensaje del recibo e **impresora** (térmica de 80 mm, de 58 mm o carta).
   - *Ajustes → Roles y usuarios:* crea un usuario para cada persona que vende.
   - *Productos → + Nuevo producto* (o *Ajustes → Catálogo*) para cargar el inventario.
   - *Ajustes → Copias en Drive:* conecta la cuenta de Google de la empresa para tener copias.

### Si alguien olvida su usuario o contraseña

- **Una persona que vende:** quien administra ve los usuarios y le pone una contraseña nueva en *Ajustes → Roles y usuarios → Contraseña*.
- **Quien administra:** en la pantalla de entrada, *Olvidé mi contraseña → Usar mi código de recuperación*. El código (`ZEY-XXXX-XXXX-XXXX-XXXX`) se crea la primera vez que entra quien administra, y se puede generar otro en *Ajustes → Roles y usuarios*. Al usarlo, Zey da un código nuevo.
- **Quien administra no tiene código** (Zey instalada antes de la 0.5.3 y nadie lo creó): con Zey **actualizada a 0.5.3 o más**, ábrela desde la terminal con la opción `--crear-codigo-recuperacion`. Zey muestra un código; luego se usa como en el punto anterior. Esta opción solo funciona si el computador todavía no tiene código.
  - Mac (Terminal): `/Applications/Zey.app/Contents/MacOS/Zey --crear-codigo-recuperacion`
  - Windows (Símbolo del sistema): `"%LOCALAPPDATA%\Programs\Zey\Zey.exe" --crear-codigo-recuperacion`

Los datos quedan en el mismo computador: en Windows en `%APPDATA%\Zey`, en Mac en `~/Library/Application Support/Zey`.

---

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

1. El repositorio es <https://github.com/Yeisy-puentes/Zey> (ya está en `electron-builder.yml`).
2. En el repositorio, *Settings → Secrets and variables → Actions → New repository secret*, agrega:
   - `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (los mismos de `.env.local`).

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
