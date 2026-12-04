// Marco común de todas las pantallas: fondo con manchas, encabezado con logo, menú y usuario.
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { SECCIONES, puedeVer } from '@compartido/permisos'
import { useSesion } from '@/estado/sesion'
import { useDrive } from '@/estado/drive'
import { useProductoRapido } from '@/estado/productoRapido'
import { useActualizacion } from '@/pantallas/Ajustes/Version'
import { cuandoCopia } from '@compartido/reglas/copias'
import { deTextoSqlite } from '@compartido/reglas/periodos'
import logoMarca from '@/assets/logo-zey-marca.png'
import estilos from './Marco.module.css'
import Lista from '@/componentes/comunes/Lista'

export function FondoAnimado(): JSX.Element {
  return (
    <div aria-hidden="true" className={estilos.fondo}>
      <div className={estilos.mancha1} />
      <div className={estilos.mancha2} />
      <div className={estilos.mancha3} />
    </div>
  )
}

/** Estado real de las copias: sin conectar, subiendo, con error o al día. Lleva a Ajustes · Copias en Drive. */
function IndicadorDrive(): JSX.Element {
  const { puede } = useSesion()
  const { estado } = useDrive()
  const conectado = !!estado?.configurado && !!estado.correo
  const titulo = !conectado ? 'Drive sin conectar'
    : estado!.enCurso ? 'Subiendo copia a Drive…'
      : estado!.ultimoError ? `La última copia falló: ${estado!.ultimoError}`
        : estado!.ultima ? `Drive al día · última copia: ${cuandoCopia(deTextoSqlite(estado!.ultima), new Date()).toLowerCase()}` : 'Drive conectado · aún sin copias'
  const clase = !conectado ? estilos.drive : estado!.ultimoError && !estado!.enCurso ? `${estilos.drive} ${estilos.driveError}` : `${estilos.drive} ${estilos.driveOk}`
  const icono = (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      style={{ animation: conectado && estado!.enCurso ? 'spin 1.2s linear infinite' : 'none' }}>
      {conectado && estado!.enCurso
        ? <><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></>
        : <><path d="M7 18a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 10 4 4 0 0 1 18 18z" />{!conectado && <path d="M4 4l16 16" />}{conectado && !estado!.ultimoError && <path d="M9.5 14l2 2 3.5-4" />}</>}
    </svg>
  )
  return puede('ajustes')
    ? <Link to="/ajustes?seccion=4" className={clase} title={titulo} aria-label={titulo}>{icono}</Link>
    : <div className={clase} role="img" title={titulo} aria-label={titulo}>{icono}</div>
}

export default function Marco(): JSX.Element {
  const { sesion, salir, puede, cambiarEmpresa } = useSesion()
  const navegar = useNavigate()
  const actualizacion = useActualizacion()
  const permisos = sesion?.permisos ?? []
  // El menú solo muestra las secciones que el rol permite.
  const secciones = SECCIONES.filter((s) => puedeVer(s.ruta, permisos, sesion?.modulos))
  const inicial = (sesion?.usuario.nombre.trim()[0] ?? 'Z').toUpperCase()
  const nuevoProducto = useProductoRapido()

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
            {actualizacion && (actualizacion.estado === 'disponible' || actualizacion.estado === 'lista') && puede('ajustes') && (
              <Link to="/ajustes?seccion=5" className={estilos.nuevaVersion}>
                {actualizacion.estado === 'lista' ? 'Instalar versión nueva' : `Nueva versión ${actualizacion.nueva ?? ''}`}
              </Link>
            )}
            {puede('editar_productos') && (
              <button type="button" className={estilos.nuevoProducto} onClick={() => nuevoProducto()} title="Nuevo producto" aria-label="Crear un producto nuevo">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            )}
            <IndicadorDrive />
            <label>
              <span className="solo-lector">Empresa activa</span>
              <Lista className={estilos.empresa} value={sesion?.empresa.id ?? ''} disabled={(sesion?.empresas.length ?? 0) < 2}
                onChange={async (e) => {
                  try {
                    await cambiarEmpresa(Number(e.target.value))
                    navegar('/')
                  } catch { /* si perdió el acceso, sigue en la empresa actual */ }
                }}>
                {sesion?.empresas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </Lista>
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
