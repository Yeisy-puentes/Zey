import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { puedeVer, rutaInicial } from '@compartido/permisos'
import { ProveedorSesion, useSesion } from './estado/sesion'
import { ProveedorTema } from './estado/tema'
import { ProveedorBandeja } from './estado/bandeja'
import Marco from './componentes/marco/Marco'
import { AvisoCodigoRecuperacion } from './componentes/comunes/CodigoRecuperacion'
import InicioSesion from './pantallas/Inicio/InicioSesion'
import Asistente from './pantallas/Inicio/Asistente'
import Panel from './pantallas/Panel/Panel'
import Productos from './pantallas/Productos/Productos'
import Vender from './pantallas/Vender/Vender'
import Fragancias from './pantallas/Fragancias/Fragancias'
import Ajustes from './pantallas/Ajustes/Ajustes'
import Compras from './pantallas/Compras/Compras'
import Informes from './pantallas/Informes/Informes'
import { ProveedorProductoRapido } from './estado/productoRapido'
import Nomina from './pantallas/Nomina/Nomina'

export default function App(): JSX.Element {
  return (
    <ProveedorSesion>
      <ConTema />
    </ProveedorSesion>
  )
}

function ConTema(): JSX.Element {
  const { inicio, sesion } = useSesion()
  return (
    <ProveedorTema inicial={inicio?.tema ?? 'morado'} claveSesion={sesion ? `${sesion.usuario.id}-${sesion.empresa.id}` : ''}>
      <Puerta />
    </ProveedorTema>
  )
}

/** Decide qué mostrar: asistente de primer uso, inicio de sesión o la app. */
function Puerta(): JSX.Element | null {
  const { cargando, inicio, sesion, error } = useSesion()
  if (cargando) return null
  if (error || !inicio) return <div role="alert" className="aviso-error" style={{ margin: 32 }}>{error || 'No se pudo abrir Zey.'}</div>
  if (inicio.necesitaAsistente) return <Asistente />
  if (!sesion) return <InicioSesion />

  const inicial = rutaInicial(sesion.permisos)
  const protegida = (ruta: string, el: ReactNode): ReactNode => (puedeVer(ruta, sesion.permisos, sesion.modulos) ? el : <Navigate to={inicial} replace />)

  return (
    // La bandeja se reinicia al cambiar de usuario o de empresa.
    <ProveedorBandeja key={`${sesion.usuario.id}-${sesion.empresa.id}`}>
      {/* Una vez por sesión: si quien administra no tiene código de recuperación, se le pide crearlo. */}
      <AvisoCodigoRecuperacion key={sesion.usuario.id} />
      <ProveedorProductoRapido>
      <HashRouter>
        <Routes>
          <Route element={<Marco />}>
            {/* La app abre en Vender (o en la primera sección que permita el rol) */}
            <Route index element={<Navigate to={inicial} replace />} />
            <Route path="panel" element={protegida('/panel', <Panel />)} />
            <Route path="productos" element={protegida('/productos', <Productos />)} />
            <Route path="vender" element={protegida('/vender', <Vender />)} />
            <Route path="fragancias" element={protegida('/fragancias', <Fragancias />)} />
            <Route path="compras" element={protegida('/compras', <Compras />)} />
            <Route path="informes" element={protegida('/informes', <Informes />)} />
            <Route path="nomina" element={protegida('/nomina', <Nomina />)} />
            <Route path="ajustes" element={protegida('/ajustes', <Ajustes />)} />
            <Route path="*" element={<Navigate to={inicial} replace />} />
          </Route>
        </Routes>
      </HashRouter>
      </ProveedorProductoRapido>
    </ProveedorBandeja>
  )
}
