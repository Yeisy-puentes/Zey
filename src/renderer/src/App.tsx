import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProveedorTema } from './estado/tema'
import { ProveedorBandeja } from './estado/bandeja'
import Marco from './componentes/marco/Marco'
import Productos from './pantallas/Productos/Productos'
import Vender from './pantallas/Vender/Vender'
import Fragancias from './pantallas/Fragancias/Fragancias'
import Ajustes from './pantallas/Ajustes/Ajustes'
import Proximamente from './pantallas/Proximamente'

export default function App(): JSX.Element {
  return (
    <ProveedorTema>
      <ProveedorBandeja>
        <HashRouter>
          <Routes>
            <Route element={<Marco />}>
              {/* La app abre en Vender */}
              <Route index element={<Navigate to="/vender" replace />} />
              <Route path="panel" element={<Proximamente seccion="panel" />} />
              <Route path="productos" element={<Productos />} />
              <Route path="vender" element={<Vender />} />
              <Route path="fragancias" element={<Fragancias />} />
              <Route path="compras" element={<Proximamente seccion="compras" />} />
              <Route path="informes" element={<Proximamente seccion="informes" />} />
              <Route path="nomina" element={<Proximamente seccion="nomina" />} />
              <Route path="ajustes" element={<Ajustes />} />
              <Route path="*" element={<Navigate to="/vender" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </ProveedorBandeja>
    </ProveedorTema>
  )
}
