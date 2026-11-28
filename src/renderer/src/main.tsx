import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fuentes incluidas en la app (funcionan sin internet)
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/dm-sans/700.css'
import '@fontsource/bricolage-grotesque/600.css'
import '@fontsource/bricolage-grotesque/800.css'
import './estilos/temas.css'
import './estilos/base.css'
import './estilos/animaciones.css'
import App from './App'

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
