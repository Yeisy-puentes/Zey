// Envoltura de window.zey: convierte cada respuesta en datos o en un error con mensaje legible.
import type { Respuesta } from '@compartido/tipos'

export const zey = window.zey

export async function pedir<T>(promesa: Promise<Respuesta<T>>): Promise<T> {
  const r = await promesa
  if (!r.ok) throw new Error(r.error)
  return r.datos
}

export function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : 'Algo salió mal. Intenta de nuevo.'
}
