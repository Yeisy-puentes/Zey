import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@compartido': resolve('src/compartido') } },
  test: { include: ['pruebas/**/*.test.ts'], environment: 'node' }
})
