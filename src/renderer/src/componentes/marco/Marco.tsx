// Marco común de todas las pantallas: fondo con manchas, encabezado con logo, menú y usuario.
import { NavLink, Outlet } from 'react-router-dom'
import { SECCIONES, puedeVer } from '@compartido/permisos'
import { useSesion } from '@/estado/sesion'
import logoMarca from '@/assets/logo-zey-marca.png'
import estilos from './Marco.module.css'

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
  const { sesion, salir } = useSesion()
  const permisos = sesion?.permisos ?? []
  // El menú solo muestra las secciones que el rol permite.
  const secciones = SECCIONES.filter((s) => puedeVer(s.ruta, permisos))
  const inicial = (sesion?.usuario.nombre.trim()[0] ?? 'Z').toUpperCase()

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
            {secciones.map((s) => (
              <NavLink key={s.ruta} to={s.ruta} className={({ isActive }) => (isActive ? estilos.activa : `pill ${estilos.opcion}`)}>
                {s.nombre}
              </NavLink>
            ))}
          </nav>
          <div className={estilos.derecha}>
            {/* Drive llega en la Etapa 4: por ahora el indicador está quieto y dice la verdad. */}
            {/* Solo ícono para que el encabezado quepa en una línea; el texto va en la descripción. */}
            <div className={estilos.drive} role="img" aria-label="Drive sin conectar" title="Drive sin conectar (llega en la Etapa 4)">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z" />
                <path d="M4 4l16 16" />
              </svg>
            </div>
            <label>
              <span className="solo-lector">Empresa activa</span>
              <select className={estilos.empresa} value={sesion?.empresa.id ?? ''} onChange={() => {}}>
                {sesion && <option value={sesion.empresa.id}>{sesion.empresa.nombre}</option>}
              </select>
            </label>
            <div className={estilos.usuario}>
              <span aria-hidden="true" className={estilos.inicial}>{inicial}</span>
              <span className={estilos.datosUsuario}>
                <span className={estilos.nombreUsuario}>{sesion?.usuario.nombre}</span>
                <span className={estilos.rolUsuario}>{sesion?.rol}</span>
              </span>
              <button type="button" className={estilos.salir} onClick={() => salir()} aria-label={`Salir de la sesión de ${sesion?.usuario.nombre ?? ''}`}>
                Salir
              </button>
            </div>
          </div>
        </header>
        <Outlet />
      </div>
    </div>
  )
}
