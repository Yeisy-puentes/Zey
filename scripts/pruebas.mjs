// Corre Vitest con el Node que trae Electron, para que better-sqlite3 (compilado para Electron) funcione en las pruebas.
// Funciona igual en Mac, Windows y GitHub Actions.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electron = require('electron') // ruta al ejecutable de Electron
const vitest = require.resolve('vitest/vitest.mjs')
const r = spawnSync(electron, [vitest, 'run', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
})
process.exit(r.status ?? 1)
