import { ejemplos } from './api/simulador'
import { useSimulacion } from './hooks/useSimulacion'

export default function App() {
  const sim = useSimulacion()

  return (
    <div className="layout">
      <aside>
        <h1>Simulador de SO</h1>
        <button onClick={() => sim.iniciar(ejemplos().then(([primero]) => primero.config))} disabled={sim.cargando}>
          Cargar ejemplo e iniciar
        </button>
        <button onClick={() => sim.paso()} disabled={!sim.id || sim.cargando || sim.estado?.terminada}>
          Paso
        </button>
        {sim.error && <p className="error" role="alert">{sim.error}</p>}
      </aside>
      <main>
        {sim.estado ? <pre>{JSON.stringify(sim.estado, null, 2)}</pre> : <p>Todavía no hay simulación.</p>}
      </main>
    </div>
  )
}
