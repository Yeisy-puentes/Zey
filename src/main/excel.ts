// Libros de Excel sin depender de Electron (se pueden probar): hojas a partir de tablas y el Excel del mes.
import ExcelJS from 'exceljs'
import type { DatosEmpresa, FormatoColumna, TablaInforme } from '@compartido/tipos'

const FORMATO_EXCEL: Record<FormatoColumna, string | undefined> = { texto: undefined, pesos: '"$" #,##0', numero: '#,##0', porcentaje: '0.0%' }

/** Nombre de hoja válido para Excel (máx. 31 caracteres, sin \ / ? * [ ] :) y que no se repita en el libro. */
function nombreHoja(libro: ExcelJS.Workbook, nombre: string): string {
  const base = nombre.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Hoja'
  let n = base, i = 2
  while (libro.getWorksheet(n)) n = `${base.slice(0, 28)} ${i++}`
  return n
}

/** Agrega una tabla como hoja (los porcentajes se guardan como fracción para que Excel los formatee). */
export function agregarHojaTabla(libro: ExcelJS.Workbook, t: TablaInforme, encabezado?: string[]): ExcelJS.Worksheet {
  const h = libro.addWorksheet(nombreHoja(libro, t.titulo))
  for (const linea of encabezado ?? []) h.addRow([linea]).font = { bold: true, size: encabezado && linea === encabezado[0] ? 14 : 11 }
  if (encabezado?.length) h.addRow([])
  const cab = h.addRow(t.columnas.map((c) => c.nombre))
  cab.font = { bold: true }
  const valorCelda = (v: string | number | null | undefined, f: FormatoColumna): string | number | null =>
    v === undefined || v === null ? null : typeof v === 'number' && f === 'porcentaje' ? v / 100 : v
  for (const f of t.filas) h.addRow(t.columnas.map((c, j) => valorCelda(f[j], c.formato)))
  if (t.total) h.addRow(t.columnas.map((c, j) => valorCelda(t.total?.[j], c.formato))).font = { bold: true }
  if (t.nota) { h.addRow([]); h.addRow([t.nota]).font = { italic: true } }
  t.columnas.forEach((c, j) => {
    const col = h.getColumn(j + 1)
    col.width = j === 0 ? 36 : c.formato === 'texto' ? 22 : 16
    const fmt = FORMATO_EXCEL[c.formato]
    if (fmt) col.numFmt = fmt
  })
  h.views = [{ state: 'frozen', ySplit: (encabezado?.length ? encabezado.length + 1 : 0) + 1 }]
  return h
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/**
 * Excel del mes (Zey_AAAA-MM.xlsx): hojas Ventas, Compras, Inventario y Utilidad.
 * Las tablas ya vienen con su título (que es el nombre de la hoja).
 */
export function libroMes(tablas: TablaInforme[], empresa: DatosEmpresa, ano: number, mes: number, generado = new Date()): ExcelJS.Workbook {
  const libro = new ExcelJS.Workbook()
  libro.creator = 'Zey'
  libro.created = generado
  const cuando = generado.toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  for (const t of tablas) {
    agregarHojaTabla(libro, t, [`${t.titulo} · ${empresa.nombre}`, `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} de ${ano} · actualizado el ${cuando}`])
  }
  return libro
}

export async function libroMesDatos(tablas: TablaInforme[], empresa: DatosEmpresa, ano: number, mes: number): Promise<Buffer> {
  return Buffer.from(await libroMes(tablas, empresa, ano, mes).xlsx.writeBuffer())
}
