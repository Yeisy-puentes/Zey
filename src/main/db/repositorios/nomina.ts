// Nómina (control interno): empleados, liquidación por período con comisiones desde las ventas, pagos e historial.
// La nómina electrónica ante la DIAN se hace con un proveedor autorizado; Zey exporta los datos.
import type Database from 'better-sqlite3'
import type { Empleado, Nomina, PagoNomina } from '@compartido/tipos'
import {
  PARAMETROS_INICIALES, clavePeriodo, liquidar, nombrePeriodo, rangoNomina, type ParametrosNomina, type PeriodoNomina
} from '@compartido/reglas/nomina'
import { aTextoSqlite } from '@compartido/reglas/periodos'
import { leerConfiguracion } from './configuracion'

const MEDIOS = ['Transferencia', 'Efectivo', 'Nequi']
const PERIODOS: PeriodoNomina[] = ['q1', 'q2', 'mes']

export function parametrosNomina(db: Database.Database, E: number): ParametrosNomina {
  const n = (clave: string, defecto: number): number => {
    const v = Number(leerConfiguracion(db, E, clave))
    return Number.isFinite(v) && leerConfiguracion(db, E, clave) !== null ? v : defecto
  }
  return {
    saludPct: n('nomina_salud_pct', PARAMETROS_INICIALES.saludPct),
    pensionPct: n('nomina_pension_pct', PARAMETROS_INICIALES.pensionPct),
    auxilioMensual: n('nomina_auxilio', PARAMETROS_INICIALES.auxilioMensual),
    topeAuxilio: n('nomina_tope_auxilio', PARAMETROS_INICIALES.topeAuxilio)
  }
}

export function listarEmpleados(db: Database.Database, E: number, soloActivos = false): Empleado[] {
  const filas = db.prepare(`SELECT id, nombre, COALESCE(cargo, '') AS cargo, salario_mensual AS salarioMensual, comision_pct AS comisionPct,
    usuario_id AS usuarioId, activo FROM empleados WHERE empresa_id = ? ${soloActivos ? 'AND activo = 1' : ''} ORDER BY id`).all(E) as (Omit<Empleado, 'activo'> & { activo: number })[]
  return filas.map((f) => ({ ...f, activo: !!f.activo }))
}

export function guardarEmpleado(db: Database.Database, E: number, d: Omit<Empleado, 'id' | 'activo'> & { id?: number }): Empleado {
  if (!d.nombre.trim()) throw new Error('Escribe el nombre del empleado.')
  if (!Number.isInteger(d.salarioMensual) || d.salarioMensual <= 0) throw new Error('El salario mensual debe ser mayor que cero.')
  if (!Number.isFinite(d.comisionPct) || d.comisionPct < 0 || d.comisionPct > 50) throw new Error('La comisión debe estar entre 0 y 50 %.')
  if (d.usuarioId && !db.prepare('SELECT 1 FROM accesos WHERE usuario_id = ? AND empresa_id = ?').get(d.usuarioId, E)) throw new Error('Ese usuario no tiene acceso a esta empresa.')
  if (d.usuarioId && db.prepare('SELECT 1 FROM empleados WHERE usuario_id = ? AND empresa_id = ? AND id IS NOT ?').get(d.usuarioId, E, d.id ?? null)) {
    throw new Error('Ese usuario ya está asignado a otro empleado.')
  }
  const v = [d.nombre.trim(), d.cargo.trim(), d.salarioMensual, d.comisionPct, d.usuarioId ?? null]
  if (d.id) {
    db.prepare('UPDATE empleados SET nombre = ?, cargo = ?, salario_mensual = ?, comision_pct = ?, usuario_id = ? WHERE id = ? AND empresa_id = ?').run(...v, d.id, E)
    return listarEmpleados(db, E).find((x) => x.id === d.id)!
  }
  const id = Number(db.prepare('INSERT INTO empleados (nombre, cargo, salario_mensual, comision_pct, usuario_id, empresa_id) VALUES (?, ?, ?, ?, ?, ?)').run(...v, E).lastInsertRowid)
  return listarEmpleados(db, E).find((x) => x.id === id)!
}

export function cambiarActivoEmpleado(db: Database.Database, E: number, id: number, activo: boolean): void {
  db.prepare('UPDATE empleados SET activo = ? WHERE id = ? AND empresa_id = ?').run(activo ? 1 : 0, id, E)
}

function validarPeriodo(ano: number, mes: number, periodo: PeriodoNomina): void {
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100 || !Number.isInteger(mes) || mes < 1 || mes > 12 || !PERIODOS.includes(periodo)) {
    throw new Error('Ese período no es válido.')
  }
}

/** Liquidación del período para todos los empleados activos (y los ya pagados aunque hoy estén inactivos). */
export function calcularNomina(db: Database.Database, E: number, ano: number, mes: number, periodo: PeriodoNomina): Nomina {
  validarPeriodo(ano, mes, periodo)
  const par = parametrosNomina(db, E)
  const clave = clavePeriodo(ano, mes, periodo)
  const { inicio, fin } = rangoNomina(ano, mes, periodo)
  const ventasDe = db.prepare('SELECT COALESCE(SUM(total), 0) AS v FROM ventas WHERE empresa_id = ? AND usuario_id = ? AND anulada = 0 AND fecha >= ? AND fecha < ?')
  const pagoDe = db.prepare('SELECT id, medio_pago AS medio, fecha, salario, auxilio, comision, deducciones, neto, ventas FROM pagos_nomina WHERE empleado_id = ? AND periodo = ?')
  const empleados = listarEmpleados(db, E).filter((e) => e.activo || pagoDe.get(e.id, clave))

  const filas = empleados.map((e) => {
    const pago = pagoDe.get(e.id, clave) as { id: number; medio: string; fecha: string; salario: number; auxilio: number; comision: number; deducciones: number; neto: number; ventas: number } | undefined
    // Si ya se pagó, se muestran los valores con que se pagó (no se recalculan).
    if (pago) {
      return { empleado: e, ventas: pago.ventas, salario: pago.salario, auxilio: pago.auxilio, comision: pago.comision, deducciones: pago.deducciones, neto: pago.neto, pago: { id: pago.id, medio: pago.medio, fecha: pago.fecha } }
    }
    const ventas = e.usuarioId ? (ventasDe.get(E, e.usuarioId, aTextoSqlite(inicio), aTextoSqlite(fin)) as { v: number }).v : 0
    return { empleado: e, ventas, ...liquidar(e.salarioMensual, e.comisionPct, ventas, periodo, par), pago: null }
  })
  return { clave, nombre: nombrePeriodo(ano, mes, periodo), filas, parametros: par }
}

/** Registra el pago de un empleado en un período (una sola vez). Guarda los valores con que se pagó. */
export function registrarPago(db: Database.Database, E: number, usuarioId: number, empleadoId: number, ano: number, mes: number, periodo: PeriodoNomina, medio: string): Nomina {
  if (!MEDIOS.includes(medio)) throw new Error('Elige el medio de pago.')
  const n = calcularNomina(db, E, ano, mes, periodo)
  const f = n.filas.find((x) => x.empleado.id === empleadoId)
  if (!f) throw new Error('Ese empleado no está en la nómina de este período.')
  if (f.pago) throw new Error(`${f.empleado.nombre} ya tiene registrado el pago de este período.`)
  db.prepare(`INSERT INTO pagos_nomina (empleado_id, periodo, salario, auxilio, comision, deducciones, neto, ventas, medio_pago, usuario_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(empleadoId, n.clave, f.salario, f.auxilio, f.comision, f.deducciones, f.neto, f.ventas, medio, usuarioId)
  return calcularNomina(db, E, ano, mes, periodo)
}

export function historialPagos(db: Database.Database, E: number): PagoNomina[] {
  return db.prepare(`SELECT p.id, e.nombre AS empleado, p.periodo, p.neto, COALESCE(p.medio_pago, '') AS medio, p.fecha
    FROM pagos_nomina p JOIN empleados e ON e.id = p.empleado_id WHERE e.empresa_id = ? ORDER BY p.id DESC LIMIT 8`).all(E) as PagoNomina[]
}
