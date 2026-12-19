import { memo } from 'react'
import { colorProceso } from '../utils/colores'
import Pid from './Pid'

// mismos símbolos que DiagramGant.print_gantt del simulador, para comparar con la consola
const SIMBOLO = { Running: '-', Ready: '.', Waiting: 'w' }

// una fila por proceso y una columna por tick; celda vacía si el proceso no existía en ese tick
function descargarCsv(gantt, tick) {
  const filas = [
    ['Proceso', ...Array.from({ length: tick }, (_, t) => t)],
    ...gantt.map(({ pid, estados }) => [`P${pid}`, ...estados.map((estado) => estado ?? '')]),
  ]
  const url = URL.createObjectURL(new Blob([filas.map((f) => f.join(',')).join('\n')], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: 'gantt.csv' }).click()
  URL.revokeObjectURL(url)
}

function Gantt({ gantt = [], tick = 0 }) {
  const actual = tick - 1 // último tick ejecutado
  return (
    <section className="panel ancho">
      <h2>Diagrama de Gantt</h2>
      {gantt.length && tick ? (
        <>
          {/* tabIndex: la caja scrollea por su cuenta, así se puede mover con las flechas del teclado */}
          <div className="gantt-scroll" tabIndex={0} role="region" aria-label="Diagrama de Gantt">
            <table className="gantt">
              <thead>
                <tr>
                  <th scope="col">Proceso</th>
                  {Array.from({ length: tick }, (_, t) => (
                    <th key={t} scope="col" className={t === actual ? 'actual' : undefined}>
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gantt.map(({ pid, estados }) => (
                  <tr key={pid} style={{ '--color': colorProceso(pid) }}>
                    <th scope="row">
                      <Pid pid={pid} />
                    </th>
                    {estados.map((estado, t) => (
                      <td
                        key={t}
                        className={[estado, t === actual && 'actual'].filter(Boolean).join(' ')}
                        title={`P${pid}, tick ${t}: ${estado ?? 'no existe'}`}
                      >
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
          <button onClick={() => descargarCsv(gantt, tick)}>Descargar CSV</button>
        </>
      ) : (
        <p className="vacio">Todavía no pasó ningún tick</p>
      )}
    </section>
  )
}

// memo: con miles de celdas, redibujarlo cuando su estado no cambió (cargando, velocidad, errores) se nota
export default memo(Gantt)
