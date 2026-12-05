// Exportar informes (PDF y Excel) y órdenes de compra (PDF).
// El PDF se arma con HTML y lo imprime Electron en una ventana oculta; Excel se arma con exceljs.
import { app, BrowserWindow, dialog, shell } from 'electron'
import { writeFileSync } from 'fs'
import { join } from 'path'
import ExcelJS from 'exceljs'
import type { DatosEmpresa, FormatoColumna, Informe, Nomina, OrdenCompra, TablaInforme } from '@compartido/tipos'
import { formatoPesos } from '@compartido/reglas/dinero'
import { nombreExcelMes } from '@compartido/reglas/copias'
import { agregarHojaTabla, libroMes } from './excel'

/** Rutas guardadas en esta sesión: solo esas se pueden "mostrar en la carpeta". */
const guardados = new Set<string>()

export function mostrarEnCarpeta(ruta: string): void {
  if (!guardados.has(ruta)) throw new Error('Ese archivo no lo guardó Zey en esta sesión.')
  shell.showItemInFolder(ruta)
}

const escapar = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
const valor = (n: number, unidad: 'pesos' | 'unidades'): string => (unidad === 'pesos' ? formatoPesos(n) : `${Math.round(n).toLocaleString('es-CO')} und`)
const nombreArchivo = (s: string): string => s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()

async function pedirRuta(ventana: BrowserWindow | null, nombre: string, ext: 'pdf' | 'xlsx'): Promise<string | null> {
  // Solo en desarrollo (nunca en la app instalada): ZEY_EXPORTAR_EN=/carpeta guarda ahí sin abrir el diálogo "Guardar como".
  if (!app.isPackaged && process.env['ZEY_EXPORTAR_EN']) return join(process.env['ZEY_EXPORTAR_EN'], `${nombreArchivo(nombre)}.${ext}`)
  const opciones = {
    title: 'Guardar como',
    defaultPath: join(app.getPath('documents'), `${nombreArchivo(nombre)}.${ext}`),
    filters: [ext === 'pdf' ? { name: 'PDF', extensions: ['pdf'] } : { name: 'Excel', extensions: ['xlsx'] }]
  }
  const r = ventana ? await dialog.showSaveDialog(ventana, opciones) : await dialog.showSaveDialog(opciones)
  return r.canceled || !r.filePath ? null : r.filePath
}

/** Imprime el HTML a PDF en una ventana oculta y devuelve los bytes. */
async function htmlAPdfDatos(html: string): Promise<Buffer> {
  const oculta = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })
  try {
    await oculta.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    return await oculta.webContents.printToPDF({ pageSize: 'Letter', printBackground: true })
  } finally {
    oculta.destroy()
  }
}

async function htmlAPdf(html: string, ruta: string): Promise<void> {
  writeFileSync(ruta, await htmlAPdfDatos(html))
  guardados.add(ruta)
}

const ESTILO = `
  * { box-sizing: border-box; }
  body { font-family: 'DM Sans', 'Helvetica Neue', Arial, sans-serif; color: #14112B; margin: 0; font-size: 12px; }
  h1 { font-size: 26px; margin: 0; letter-spacing: -.02em; }
  .cab { display: flex; align-items: center; gap: 14px; border-bottom: 3px solid #FFB627; padding-bottom: 12px; margin-bottom: 18px; }
  .cab img { width: 56px; height: 56px; object-fit: contain; border-radius: 10px; }
  .muted { color: #5B5775; }
  .grande { font-size: 30px; font-weight: 800; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #5B5775; border-bottom: 1px solid #DDD; padding: 6px; }
  td { padding: 7px 6px; border-bottom: 1px solid #EEE; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .total td { font-weight: 800; border-top: 2px solid #14112B; }
  .pie { margin-top: 24px; font-size: 10px; color: #8A86A8; }
`

function cabecera(empresa: DatosEmpresa, titulo: string, subtitulo: string): string {
  return `<div class="cab">${empresa.logo ? `<img src="${empresa.logo}">` : ''}
    <div><h1>${escapar(titulo)}</h1><div class="muted">${escapar(empresa.nombre)}${empresa.nit ? ` · NIT ${escapar(empresa.nit)}` : ''} · ${escapar(subtitulo)}</div></div></div>`
}

/** Gráfica de barras estática (SVG) para el PDF. */
function barrasSvg(inf: Informe, acento: string): string {
  if (!inf.serie.length) return ''
  const max = Math.max(...inf.serie.map((p) => Math.max(p.valor, p.anterior ?? 0)), 1)
  const ancho = 680, alto = 180, paso = ancho / inf.serie.length
  const barras = inf.serie.map((p, i) => {
    const h = (p.valor / max) * (alto - 20)
    const x = i * paso + paso * 0.2
    const etiqueta = p.etiqueta.length > 12 ? `${p.etiqueta.slice(0, 11)}…` : p.etiqueta
    return `<rect x="${x}" y="${alto - h}" width="${paso * 0.6}" height="${h}" rx="4" fill="${acento}"/>
      <text x="${x + paso * 0.3}" y="${alto + 14}" font-size="9" text-anchor="middle" fill="#5B5775">${escapar(etiqueta)}</text>`
  }).join('')
  return `<svg width="${ancho}" height="${alto + 20}" viewBox="0 0 ${ancho} ${alto + 20}">${barras}</svg>`
}

function celdaPdf(v: string | number | null | undefined, f: FormatoColumna): string {
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'string') return escapar(v)
  if (f === 'pesos') return formatoPesos(v)
  if (f === 'porcentaje') return `${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`
  return v.toLocaleString('es-CO')
}

function tablaPdf(t: TablaInforme): string {
  const cls = (f: FormatoColumna): string => (f === 'texto' ? '' : ' class="num"')
  const cab = t.columnas.map((c) => `<th${cls(c.formato)}>${escapar(c.nombre)}</th>`).join('')
  const filas = t.filas.map((f) => `<tr>${t.columnas.map((c, j) => `<td${cls(c.formato)}>${celdaPdf(f[j], c.formato)}</td>`).join('')}</tr>`).join('')
  const total = t.total ? `<tfoot><tr class="total">${t.columnas.map((c, j) => `<td${cls(c.formato)}>${celdaPdf(t.total?.[j], c.formato)}</td>`).join('')}</tr></tfoot>` : ''
  return `<h3 style="margin-top:22px">${escapar(t.titulo)}</h3>
    ${t.filas.length ? `<table><thead><tr>${cab}</tr></thead><tbody>${filas}</tbody>${total}</table>` : '<p class="muted">No hay datos en este período.</p>'}
    ${t.nota ? `<p class="muted">${escapar(t.nota)}</p>` : ''}`
}

export async function informeAPdf(ventana: BrowserWindow | null, inf: Informe, empresa: DatosEmpresa, acento: string): Promise<string | null> {
  const ruta = await pedirRuta(ventana, `Informe ${inf.titulo} ${inf.rango}`, 'pdf')
  if (!ruta) return null
  const filas = inf.serie.map((p) => `<tr><td>${escapar(p.etiqueta)}</td><td class="num">${valor(p.valor, inf.unidad)}</td>${inf.comparable ? `<td class="num">${valor(p.anterior ?? 0, inf.unidad)}</td>` : ''}</tr>`).join('')
  const cats = inf.categorias.map((c) => `<tr><td>${escapar(c.nombre)}</td><td class="num">${formatoPesos(c.valor)}</td><td class="num">${c.porcentaje} %</td></tr>`).join('')
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${ESTILO}</style></head><body>
    ${cabecera(empresa, `Informe de ${inf.titulo.toLowerCase()}`, inf.rango)}
    <div class="grande">${valor(inf.total, inf.unidad)}</div>
    ${inf.variacion ? `<div class="muted">${escapar(inf.variacion)}</div>` : ''}
    <div style="margin-top:16px">${barrasSvg(inf, acento)}</div>
    <table><thead><tr><th>Detalle</th><th class="num">Valor</th>${inf.comparable ? '<th class="num">Período anterior</th>' : ''}</tr></thead><tbody>${filas}</tbody>
      <tfoot><tr class="total"><td>Total</td><td class="num">${valor(inf.serie.reduce((a, p) => a + p.valor, 0), inf.unidad)}</td>${inf.comparable ? `<td class="num">${valor(inf.serie.reduce((a, p) => a + (p.anterior ?? 0), 0), inf.unidad)}</td>` : ''}</tr></tfoot></table>
    ${cats ? `<h3 style="margin-top:22px">Ventas por categoría</h3><table><thead><tr><th>Categoría</th><th class="num">Ventas</th><th class="num">Participación</th></tr></thead><tbody>${cats}</tbody></table>` : ''}
    ${inf.tablas.map(tablaPdf).join('')}
    <h3 style="margin-top:22px">Análisis</h3><ul>${inf.frases.map((f) => `<li>${escapar(f.texto)}</li>`).join('')}</ul>
    <div class="pie">Generado con Zey el ${new Date().toLocaleString('es-CO')}</div>
  </body></html>`
  await htmlAPdf(html, ruta)
  return ruta
}

/** Agrega al libro las hojas de un informe (detalle, por categoría y más vendidos). */
export function agregarHojasInforme(libro: ExcelJS.Workbook, inf: Informe, empresa: DatosEmpresa, conExtras = true): void {
  const formato = inf.unidad === 'pesos' ? '"$" #,##0' : '#,##0'

  const hoja = libro.addWorksheet(inf.titulo.slice(0, 31))
  hoja.addRow([`Informe de ${inf.titulo.toLowerCase()} · ${empresa.nombre}`]).font = { bold: true, size: 14 }
  hoja.addRow([inf.rango])
  hoja.addRow([])
  const cab = hoja.addRow(['Detalle', 'Valor', ...(inf.comparable ? ['Período anterior'] : [])])
  cab.font = { bold: true }
  for (const p of inf.serie) hoja.addRow([p.etiqueta, p.valor, ...(inf.comparable ? [p.anterior ?? 0] : [])])
  const tot = hoja.addRow(['Total', inf.serie.reduce((a, p) => a + p.valor, 0), ...(inf.comparable ? [inf.serie.reduce((a, p) => a + (p.anterior ?? 0), 0)] : [])])
  tot.font = { bold: true }
  hoja.getColumn(1).width = 34
  hoja.getColumn(2).width = 18
  hoja.getColumn(3).width = 18
  hoja.getColumn(2).numFmt = formato
  hoja.getColumn(3).numFmt = formato

  if (conExtras && inf.categorias.length) {
    const h2 = libro.addWorksheet('Por categoría')
    h2.addRow(['Categoría', 'Ventas', 'Participación']).font = { bold: true }
    for (const c of inf.categorias) h2.addRow([c.nombre, c.valor, c.porcentaje / 100])
    h2.getColumn(1).width = 30
    h2.getColumn(2).width = 18
    h2.getColumn(2).numFmt = '"$" #,##0'
    h2.getColumn(3).numFmt = '0%'
  }
  if (conExtras && inf.masVendidos.length) {
    const h3 = libro.addWorksheet('Más vendidos')
    h3.addRow(['Producto', 'Unidades']).font = { bold: true }
    for (const m of inf.masVendidos) h3.addRow([m.nombre, m.cantidad])
    h3.getColumn(1).width = 36
  }
  if (conExtras) for (const t of inf.tablas) agregarHojaTabla(libro, t)
}

export function libroInforme(inf: Informe, empresa: DatosEmpresa): ExcelJS.Workbook {
  const libro = new ExcelJS.Workbook()
  libro.creator = 'Zey'
  agregarHojasInforme(libro, inf, empresa)
  return libro
}

export async function informeAExcel(ventana: BrowserWindow | null, inf: Informe, empresa: DatosEmpresa): Promise<string | null> {
  const ruta = await pedirRuta(ventana, `Informe ${inf.titulo} ${inf.rango}`, 'xlsx')
  if (!ruta) return null
  await libroInforme(inf, empresa).xlsx.writeFile(ruta)
  guardados.add(ruta)
  return ruta
}

/** Excel del informe en memoria (para subirlo a Drive). */
export async function informeExcelDatos(inf: Informe, empresa: DatosEmpresa): Promise<Buffer> {
  return Buffer.from(await libroInforme(inf, empresa).xlsx.writeBuffer())
}

/** Excel del mes (Zey_AAAA-MM.xlsx) guardado donde la persona elija. */
export async function excelMesAArchivo(ventana: BrowserWindow | null, tablas: TablaInforme[], empresa: DatosEmpresa, ano: number, mes: number): Promise<string | null> {
  const ruta = await pedirRuta(ventana, nombreExcelMes(ano, mes).replace(/\.xlsx$/, ''), 'xlsx')
  if (!ruta) return null
  await libroMes(tablas, empresa, ano, mes).xlsx.writeFile(ruta)
  guardados.add(ruta)
  return ruta
}

function htmlOrden(o: OrdenCompra, empresa: DatosEmpresa): string {
  const filas = o.lineas.map((l) => `<tr><td>${escapar(l.nombre)}</td><td class="num">${l.cantidad}</td><td class="num">${formatoPesos(l.costo)}</td><td class="num">${formatoPesos(l.cantidad * l.costo)}</td></tr>`).join('')
  const fecha = new Date(o.fecha.replace(' ', 'T') + 'Z').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>${ESTILO}</style></head><body>
    ${cabecera(empresa, `Orden de compra ${o.codigo}`, fecha)}
    <p><strong>Proveedor:</strong> ${escapar(o.proveedor)}${o.telefono ? ` · ${escapar(o.telefono)}` : ''}</p>
    ${empresa.direccion || empresa.telefono ? `<p class="muted">Entregar en: ${escapar([empresa.direccion, empresa.telefono].filter(Boolean).join(' · '))}</p>` : ''}
    <table><thead><tr><th>Producto</th><th class="num">Cantidad</th><th class="num">Costo unitario</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${filas}</tbody><tfoot><tr class="total"><td colspan="3">Total</td><td class="num">${formatoPesos(o.total)}</td></tr></tfoot></table>
    <div class="pie">Generada con Zey</div>
  </body></html>`
  return html
}

export async function ordenAPdf(ventana: BrowserWindow | null, o: OrdenCompra, empresa: DatosEmpresa): Promise<string | null> {
  const ruta = await pedirRuta(ventana, `Orden de compra ${o.codigo} ${o.proveedor}`, 'pdf')
  if (!ruta) return null
  await htmlAPdf(htmlOrden(o, empresa), ruta)
  return ruta
}

/** PDF de la orden en memoria (para subirlo a Drive). */
export const ordenPdfDatos = (o: OrdenCompra, empresa: DatosEmpresa): Promise<Buffer> => htmlAPdfDatos(htmlOrden(o, empresa))

/** Nómina del período en Excel (para el contador o el proveedor de nómina electrónica). */
export async function nominaAExcel(ventana: BrowserWindow | null, n: Nomina, empresa: DatosEmpresa): Promise<string | null> {
  const ruta = await pedirRuta(ventana, `Nómina ${n.nombre}`, 'xlsx')
  if (!ruta) return null
  const libro = new ExcelJS.Workbook()
  libro.creator = 'Zey'
  const h = libro.addWorksheet('Nómina')
  h.addRow([`Nómina · ${empresa.nombre}${empresa.nit ? ` · NIT ${empresa.nit}` : ''}`]).font = { bold: true, size: 14 }
  h.addRow([n.nombre])
  h.addRow([`Salud ${n.parametros.saludPct} % · Pensión ${n.parametros.pensionPct} % · Auxilio de transporte mensual ${formatoPesos(n.parametros.auxilioMensual)}`])
  h.addRow([])
  h.addRow(['Empleado', 'Cargo', 'Salario mensual', 'Salario del período', 'Auxilio de transporte', 'Ventas', 'Comisión %', 'Comisión', 'Salud y pensión', 'Neto', 'Estado', 'Medio de pago']).font = { bold: true }
  for (const f of n.filas) {
    h.addRow([f.empleado.nombre, f.empleado.cargo, f.empleado.salarioMensual, f.salario, f.auxilio, f.ventas, f.empleado.comisionPct / 100,
      f.comision, f.deducciones, f.neto, f.pago ? 'Pagado' : 'Pendiente', f.pago?.medio ?? ''])
  }
  const suma = (k: 'salario' | 'auxilio' | 'comision' | 'deducciones' | 'neto'): number => n.filas.reduce((a, f) => a + f[k], 0)
  h.addRow(['Total', '', '', suma('salario'), suma('auxilio'), '', '', suma('comision'), suma('deducciones'), suma('neto')]).font = { bold: true }
  h.columns.forEach((c, i) => { c.width = i < 2 ? 26 : 16 })
  for (const col of [3, 4, 5, 6, 8, 9, 10]) h.getColumn(col).numFmt = '"$" #,##0'
  h.getColumn(7).numFmt = '0.0%'
  h.addRow([])
  h.addRow(['Control interno. La nómina electrónica ante la DIAN se hace con un proveedor autorizado.']).font = { italic: true }
  await libro.xlsx.writeFile(ruta)
  guardados.add(ruta)
  return ruta
}
