// Secciones que llegan en etapas siguientes: se ven con el mismo estilo y dicen qué traerán.
const INFO: Record<string, { titulo: string; etapa: number; color: string; incluye: string[] }> = {
  panel: { titulo: 'Panel principal', etapa: 2, color: '#9B5DE5', incluye: ['Estantes de líquido por categoría', 'Ventas de hoy', 'Movimientos recientes'] },
  compras: { titulo: 'Compras y proveedores', etapa: 3, color: '#FFB627', incluye: ['Tarjetas de proveedores', 'Pedido sugerido según el stock mínimo', 'Orden de compra en PDF'] },
  informes: { titulo: 'Informes', etapa: 3, color: '#4CC9F0', incluye: ['Gráficas animadas por período', 'Ventas por categoría y más vendidos', 'Exportar a PDF y Excel'] },
  nomina: { titulo: 'Nómina', etapa: 5, color: '#2EE6A8', incluye: ['Salarios y comisiones por ventas', 'Registro de pagos', 'Exportar a Excel'] }
}

export default function Proximamente({ seccion }: { seccion: keyof typeof INFO }): JSX.Element {
  const s = INFO[seccion]
  return (
    <main style={{ flex: 1, width: '100%', maxWidth: 1400, margin: '0 auto', padding: '24px 32px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="entra">
        <h1 className="titulo-pagina">{s.titulo}</h1>
        <p className="subtitulo-pagina">Esta sección llega en la Etapa {s.etapa}.</p>
      </div>
      <section className="tarjeta aparece" style={{ maxWidth: 560 }}>
        <h2 className="titulo-seccion" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 5, background: s.color }} />
          Qué traerá
        </h2>
        <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, color: 'var(--muted)', fontSize: 15 }}>
          {s.incluye.map((x) => <li key={x}>{x}</li>)}
        </ul>
      </section>
    </main>
  )
}
