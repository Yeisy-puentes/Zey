/// <reference types="vite/client" />
import type { ApiZey } from '../../preload'

declare global {
  interface Window {
    zey: ApiZey
  }
}
