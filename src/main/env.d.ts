/// <reference types="electron-vite/node" />

// Datos de la app de Google para las copias en Drive. Se ponen al compilar (archivo .env.local o secretos de GitHub).
interface ImportMetaEnv {
  readonly MAIN_VITE_GOOGLE_CLIENT_ID?: string
  readonly MAIN_VITE_GOOGLE_CLIENT_SECRET?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
