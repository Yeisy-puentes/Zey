// Formas de frasco del prototipo (Fragancias.dc.html): nombre, recorte, radio, escala y color de la tapa.
import type { FormaFrasco } from './tipos'

export interface DibujoFrasco {
  etiqueta: string
  recorte: string
  radio: string
  escala: number
  tapa: string
}

const RECTO = 'polygon(0 0,100% 0,100% 100%,0 100%)'

export const FORMAS_FRASCO: Record<FormaFrasco, DibujoFrasco> = {
  clasico: { etiqueta: 'Clásico', recorte: RECTO, radio: '18px', escala: 1, tapa: '#C9CCD3' },
  atomizador: { etiqueta: 'Atomizador', recorte: RECTO, radio: '30px', escala: 0.7, tapa: '#4CC9F0' },
  facetado: {
    etiqueta: 'Facetado',
    recorte: 'polygon(18% 0,82% 0,100% 18%,100% 82%,82% 100%,18% 100%,0 82%,0 18%)',
    radio: '4px',
    escala: 1.1,
    tapa: '#9B5DE5'
  },
  lujo: { etiqueta: 'Trapecio de lujo', recorte: 'polygon(10% 0,90% 0,100% 100%,0 100%)', radio: '10px', escala: 1.25, tapa: '#FFB627' },
  redondo: { etiqueta: 'Redondo', recorte: RECTO, radio: '50%', escala: 1.15, tapa: '#F15BB5' }
}

export const LISTA_FORMAS = Object.keys(FORMAS_FRASCO) as FormaFrasco[]
