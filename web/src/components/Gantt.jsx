import { colorProceso } from '../utils/colores'
import Pid from './Pid'

// mismos símbolos que DiagramGant.print_gantt del simulador, para comparar con la consola
const SIMBOLO = { Running: '-', Ready: '.', Waiting: 'w' }

export default function Gantt({ gantt = [], tick = 0 }) {
  const actual = tick - 1   // último tick ejecutado
  return (
    <section className="panel ancho">
      <h2>Diagrama de Gantt</h2>
      {gantt.length && tick ? (
        <>
          <div className="gantt-scroll">
            <table className="gantt">
              <thead>
                <tr>
                  <th scope="col">Proceso</th>
                  {Array.from({ length: tick }, (_, t) => (
                    <th key={t} scope="col" className={t === actual ? 'actual' : undefined}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gantt.map(({ pid, estados }) => (
                  <tr key={pid} style={{ '--color': colorProceso(pid) }}>
                    <th scope="row"><Pid pid={pid} /></th>
                    {estados.map((estado, t) => (
                      <td key={t} className={[estado, t === actual && 'actual'].filter(Boolean).join(' ')}
                          title={`P${pid}, tick ${t}: ${estado ?? 'no existe'}`}>
                        {SIMBOLO[estado] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="leyenda">
            <span className="Running">-</span> Running <span className="Ready">.</span> Ready{' '}
            <span className="Waiting">w</span> Waiting
          </p>
        </>
      ) : (
        <p className="vacio">Todavía no pasó ningún tick</p>
      )}
    </section>
  )
}
