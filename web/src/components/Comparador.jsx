import { SCHEDULERS } from '../utils/schedulers'
import Gantt from './Gantt'
import Metricas from './Metricas'

// la misma carga corrida hasta el final con dos schedulers, lado a lado
export default function Comparador({ comparacion, onCerrar }) {
  return (
    <section className="panel" aria-label="Comparación de schedulers">
      <div className="botones">
        <h2>Comparación</h2>
        <button onClick={onCerrar}>Volver a la simulación</button>
      </div>
      {comparacion.cargando && <p role="status">Corriendo las dos simulaciones…</p>}
      {comparacion.error && (
        <p className="error" role="alert">
          {comparacion.error}
        </p>
      )}
      {comparacion.resultados && (
        <div className="comparacion">
          {comparacion.resultados.map(({ scheduler, estado: e }) => (
            <div key={scheduler}>
              <h3>{SCHEDULERS[scheduler]}</h3>
              <Metricas tick={e.tick} metricas={e.metricas} pcbs={e.pcbs} />
              <Gantt gantt={e.gantt} tick={e.tick} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
