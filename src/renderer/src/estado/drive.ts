// Estado de las copias en Drive para la interfaz (se relee cuando empieza o termina una copia).
import { useCallback, useEffect, useState } from 'react'
import type { EstadoDrive, ProgresoCopia } from '@compartido/tipos'
import { pedir, zey } from '@/api'

export function useDrive(): { estado: EstadoDrive | null; progreso: ProgresoCopia | null; recargar: () => Promise<void> } {
  const [estado, setEstado] = useState<EstadoDrive | null>(null)
  const [progreso, setProgreso] = useState<ProgresoCopia | null>(null)

  const recargar = useCallback(async () => {
    try { setEstado(await pedir(zey.drive.estado())) } catch { /* sin sesión todavía */ }
  }, [])

  useEffect(() => {
    recargar()
    const quitar1 = zey.drive.alCambiar(() => { recargar() })
    const quitar2 = zey.drive.alProgreso(setProgreso)
    return () => { quitar1(); quitar2() }
  }, [recargar])

  return { estado, progreso, recargar }
}
