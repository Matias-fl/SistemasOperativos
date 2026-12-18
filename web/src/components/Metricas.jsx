export default function Metricas({ tick, metricas, pcbs = [] }) {
  const terminados = pcbs.filter((p) => p.estado === 'Terminated')
  const turnaround = terminados.length
    ? (terminados.reduce((suma, p) => suma + p.turnaround, 0) / terminados.length).toFixed(1)
    : '—'

  const datos = [
    ['Tick', tick ?? '—'],
    ['Uso de CPU', metricas ? `${metricas.usoCpu}%` : '—'],
    ['Page faults', metricas?.pageFaults ?? '—'],
    ['Terminados', `${terminados.length} de ${pcbs.length}`],
    ['Turnaround promedio', turnaround],
  ]

  return (
    <section className="panel ancho" aria-label="Métricas">
      <dl className="metricas">
        {datos.map(([nombre, valor]) => (
          <div key={nombre}>
            <dt>{nombre}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
