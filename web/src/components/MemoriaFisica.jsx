import { colorProceso } from '../utils/colores'

export default function MemoriaFisica({ frames = [], memoria = [] }) {
  const frameSize = frames.length ? memoria.length / frames.length : 0
  return (
    <section className="panel ancho">
      <h2>Memoria física</h2>
      {frames.length ? (
        <ul className="frames">
          {frames.map(({ frame, pid, pagina }) => (
            <li
              key={frame}
              className={pid == null ? 'frame libre' : 'frame'}
              style={pid == null ? undefined : { '--color': colorProceso(pid) }}
            >
              <strong>Frame {frame}</strong>
              <span>{pid == null ? 'Libre' : `P${pid} · página ${pagina}`}</span>
              <ol className="celdas">
                {memoria.slice(frame * frameSize, (frame + 1) * frameSize).map((celda, i) => (
                  <li key={i}>{celda || '·'}</li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      ) : (
        <p className="vacio">Sin datos de memoria</p>
      )}
    </section>
  )
}
