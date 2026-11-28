// Progreso de 0 a 1 para animar al entrar o al cambiar de datos (sin nada "en vivo").
import { useEffect, useState } from 'react'

const sinMovimiento = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Corre una vez cada vez que cambia `clave`. Con movimiento reducido, salta directo a 1. */
export function useProgreso(clave: unknown, duracionMs: number): number {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (sinMovimiento()) { setT(1); return }
    setT(0)
    const inicio = performance.now()
    let id = 0
    const paso = (ahora: number): void => {
      const x = Math.min(1, (ahora - inicio) / duracionMs)
      setT(x)
      if (x < 1) id = requestAnimationFrame(paso)
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
  }, [clave, duracionMs])
  return t
}

export const desacelerar = (x: number): number => 1 - Math.pow(1 - x, 3)

/** Crecimiento con un pequeño rebote al final (back-out), como las barras del prototipo. */
export function rebote(x: number): number {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}
