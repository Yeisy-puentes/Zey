// Diseño compartido por el inicio de sesión y el asistente (Login.dc.html):
// a la izquierda el logo, el titular y 5 frascos de líquido; a la derecha la tarjeta.
import type { ReactNode } from 'react'
import { FondoAnimado } from '@/componentes/marco/Marco'
import logoZey from '@/assets/logo-zey-inicio.png'

const TANQUES = [70, 40, 85, 55, 30].map((p, i) => ({
  color: ['#9B5DE5', '#4CC9F0', '#FF6B6B', '#FFB627', '#2EE6A8'][i],
  nivel: `${p}%`,
  alto: [150, 120, 170, 135, 110][i],
  retraso: `${i * 140}ms`,
  giro: `${5 + i}s`
}))

export default function LayoutInicio({ etiqueta, children }: { etiqueta: string; children: ReactNode }): JSX.Element {
  // overflow clip (no hidden): con hidden, al abrir un diálogo la pantalla quedaba corrida de lado.
  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', overflow: 'clip', transition: 'background .5s' }}>
      <FondoAnimado />
      <main style={{ position: 'relative', minHeight: '100vh', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 48, padding: '40px 32px', maxWidth: 1300, margin: '0 auto' }}>
        <section style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 26, animation: 'rise .8s cubic-bezier(.2,.8,.2,1) both' }}>
          {/* Logo oficial (fondo blanco) en una placa redondeada */}
          <img src={logoZey} alt="Zey" width={112} height={112}
            style={{ borderRadius: 28, boxShadow: '0 14px 40px rgba(47,107,255,.35)', display: 'block' }} />
          <h1 className="grotesca" style={{ margin: 0, fontSize: 60, lineHeight: 1, letterSpacing: '-.04em' }}>
            Tu inventario,<br /><span style={{ color: '#2EE6A8' }}>siempre vivo</span><br />y a salvo en Drive.
          </h1>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 18, maxWidth: 520 }}>Ventas, compras, stock e informes de todas tus empresas en una sola app.</p>
          <div aria-hidden="true" style={{ display: 'flex', gap: 14, alignItems: 'flex-end', height: 170 }}>
            {TANQUES.map((t, i) => (
              <div key={i} style={{ position: 'relative', width: 70, height: t.alto, borderRadius: 18, overflow: 'hidden', background: t.color, animation: 'rise .8s both', animationDelay: t.retraso }}>
                <div style={{ position: 'absolute', inset: 0, animation: 'fill 1.8s cubic-bezier(.2,.8,.2,1) both', animationDelay: t.retraso }}>
                  <div style={{ position: 'absolute', width: 240, height: 240, left: '50%', marginLeft: -120, bottom: t.nivel, borderRadius: '40%', background: 'var(--bg)', animation: `spin ${t.giro} linear infinite` }} />
                </div>
                <span style={{ position: 'absolute', bottom: 6, left: '40%', width: 7, height: 7, borderRadius: '50%', background: 'rgba(var(--ov),.75)', animation: 'bubble 3s ease-in infinite', animationDelay: t.retraso }} />
              </div>
            ))}
          </div>
        </section>
        <section aria-label={etiqueta} className="panel-lateral"
          style={{ flex: '1 1 380px', maxWidth: 460, borderRadius: 30, padding: 30, gap: 18, boxShadow: '0 40px 80px rgba(0,0,0,.45)', animation: 'pop .6s .2s cubic-bezier(.2,.8,.2,1) both' }}>
          {children}
        </section>
      </main>
    </div>
  )
}
