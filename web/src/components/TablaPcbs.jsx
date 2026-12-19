import Pid from './Pid'

export default function TablaPcbs({ pcbs = [] }) {
  return (
    <section className="panel ancho">
      <h2>Procesos (PCB)</h2>
      {pcbs.length ? (
        <div className="tabla-scroll" tabIndex={0} role="region" aria-label="Tabla de procesos">
          <table className="tabla">
            <thead>
              <tr>
                {['PID', 'Programa', 'Estado', 'PC', 'Prioridad', 'Páginas cargadas', 'Turnaround', 'Espera'].map(
                  (t) => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {pcbs.map((p) => {
                const paginas = Object.values(p.pageTable ?? {})
                return (
                  <tr key={p.pid}>
                    <td>
                      <Pid pid={p.pid} />
                    </td>
                    <td>{p.programa}</td>
                    <td>{p.estado}</td>
                    <td>{p.pc}</td>
                    <td>{p.prioridad}</td>
                    <td>
                      {paginas.filter((f) => f != null).length} de {paginas.length}
                    </td>
                    <td>{p.turnaround ?? '—'}</td>
                    <td>{p.espera}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="vacio">No hay procesos</p>
      )}
    </section>
  )
}
