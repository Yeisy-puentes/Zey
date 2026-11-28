// Reglas de las fragancias preparadas (diseño/docs/reglas-de-negocio.md).
import { redondearMil } from './dinero'

/** Precio de venta = tabla[tamaño][porcentaje] + lo que suma el frasco. */
export function precioFragancia(precioTabla: number, valorExtraFrasco: number): number {
  return precioTabla + valorExtraFrasco
}

/** Esencia usada = redondear(tamaño × porcentaje / 100). 100 ml al 80 % = 80 ml. */
export function mlEsencia(tamanoMl: number, porcentaje: number): number {
  return Math.round((tamanoMl * porcentaje) / 100)
}

/** Alcohol y fijador = tamaño − esencia. */
export function mlAlcohol(tamanoMl: number, porcentaje: number): number {
  return tamanoMl - mlEsencia(tamanoMl, porcentaje)
}

/** Costo aproximado = esencia × costo/ml + alcohol × costo/ml alcohol + costo del frasco. */
export function costoFragancia(
  tamanoMl: number,
  porcentaje: number,
  costoMlEsencia: number,
  costoMlAlcohol: number,
  costoFrasco: number
): number {
  return (
    mlEsencia(tamanoMl, porcentaje) * costoMlEsencia +
    mlAlcohol(tamanoMl, porcentaje) * costoMlAlcohol +
    costoFrasco
  )
}

/** Sugerencia al agregar un porcentaje: precio_último × (0.6 + 0.4 × nuevo / último), redondeado a mil. */
export function sugerirPrecioPorcentaje(precioUltimo: number, nuevo: number, ultimo: number): number {
  return redondearMil(precioUltimo * (0.6 + (0.4 * nuevo) / ultimo))
}

/** Sugerencia al agregar un tamaño: precio_100ml × (0.35 + 0.65 × nuevo / 100), redondeado a mil. */
export function sugerirPrecioTamano(precioReferencia: number, nuevoMl: number, referenciaMl = 100): number {
  return redondearMil(precioReferencia * (0.35 + (0.65 * nuevoMl) / referenciaMl))
}

export interface DisponibilidadFragancia {
  mlEnBodega: number
  /** ml de esta esencia que ya están en la bandeja (reservados). */
  mlReservados: number
  mlNecesarios: number
  frascosEnBodega: number
  /** frascos de este tipo que ya están en la bandeja. */
  frascosReservados: number
}

export type ResultadoValidacion =
  | { ok: true; mlRestantes: number; frascosRestantes: number }
  | { ok: false; motivo: 'esencia' | 'frasco'; mensaje: string; mlRestantes: number; frascosRestantes: number }

/** Valida antes de agregar a la bandeja: debe alcanzar la esencia y quedar al menos 1 frasco. */
export function validarPreparacion(d: DisponibilidadFragancia): ResultadoValidacion {
  const mlDisponibles = d.mlEnBodega - d.mlReservados
  const frascosDisponibles = d.frascosEnBodega - d.frascosReservados
  const mlRestantes = Math.max(mlDisponibles - d.mlNecesarios, 0)
  const frascosRestantes = Math.max(frascosDisponibles, 0)
  if (mlDisponibles < d.mlNecesarios) {
    return { ok: false, motivo: 'esencia', mensaje: `No alcanza la esencia: quedan ${Math.max(mlDisponibles, 0)} ml`, mlRestantes, frascosRestantes }
  }
  if (frascosDisponibles < 1) {
    return { ok: false, motivo: 'frasco', mensaje: 'No quedan frascos de este tipo', mlRestantes, frascosRestantes }
  }
  return { ok: true, mlRestantes, frascosRestantes }
}
