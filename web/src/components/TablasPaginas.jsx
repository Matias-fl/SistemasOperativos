import Pid from './Pid'

export default function TablasPaginas({ pcbs = [] }) {
  return (
    <section className="panel ancho">
      <h2>Tablas de páginas</h2>
      {pcbs.length ? (
        <div className="tablas-paginas">
          {pcbs.map((pcb) => (
            <table key={pcb.pid}>
              <caption>
                <Pid pid={pcb.pid} />
              </caption>
              <thead>
                <tr>
                  <th scope="col">Página</th>
                  <th scope="col">Frame</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(pcb.pageTable ?? {}).map(([pagina, frame]) => (
                  <tr key={pagina}>
                    <td>{pagina}</td>
                    <td>{frame ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      ) : (
        <p className="vacio">No hay procesos</p>
      )}
    </section>
  )
}
