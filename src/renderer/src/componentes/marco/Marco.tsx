// Marco común de todas las pantallas: fondo con manchas, encabezado con logo y menú.
import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import type { Empresa } from '@compartido/tipos'
import { pedir, zey } from '@/api'
import logoMarca from '@/assets/logo-zey-marca.png'
import estilos from './Marco.module.css'

const SECCIONES: [string, string][] = [
  ['/panel', 'Panel'],
  ['/productos', 'Productos'],
  ['/vender', 'Vender'],
  ['/fragancias', 'Fragancias'],
  ['/compras', 'Compras'],
  ['/informes', 'Informes'],
  ['/nomina', 'Nómina'],
  ['/ajustes', 'Ajustes']
]

export function FondoAnimado(): JSX.Element {
  return (
    <div aria-hidden="true" className={estilos.fondo}>
      <div className={estilos.mancha1} />
      <div className={estilos.mancha2} />
      <div className={estilos.mancha3} />
    </div>
  )
}

export default function Marco(): JSX.Element {
  const [empresa, setEmpresa] = useState<Empresa | null>(null)

  useEffect(() => {
    pedir(zey.empresa.actual()).then(setEmpresa).catch(() => setEmpresa(null))
  }, [])

  return (
    <div className={estilos.raiz}>
      <FondoAnimado />
      <div className={estilos.contenido}>
        <header className={estilos.encabezado}>
          <div className={estilos.marca}>
            <div className={estilos.cajaLogo}>
              <img src={logoMarca} alt="" className={estilos.logo} />
            </div>
            <div className={estilos.nombre}>Zey</div>
          </div>
          <nav aria-label="Secciones" className={estilos.menu}>
            {SECCIONES.map(([ruta, nombre]) => (
              <NavLink key={ruta} to={ruta} className={({ isActive }) => (isActive ? estilos.activa : `pill ${estilos.opcion}`)}>
                {nombre}
              </NavLink>
            ))}
          </nav>
          <div className={estilos.derecha}>
            {/* Drive llega en la Etapa 4: por ahora el indicador está quieto y dice la verdad. */}
            <div className={estilos.drive}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z" />
              </svg>
              Drive sin conectar
            </div>
            <label>
              <span className="solo-lector">Empresa activa</span>
              <select className={estilos.empresa} value={empresa?.id ?? ''} onChange={() => {}}>
                {empresa && <option value={empresa.id}>{empresa.nombre}</option>}
              </select>
            </label>
          </div>
        </header>
        <Outlet />
      </div>
    </div>
  )
}
