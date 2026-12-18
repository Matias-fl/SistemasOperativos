import { ejemplos } from './api/simulador'
import Cpu from './components/Cpu'
import DispositivoIO from './components/DispositivoIO'
import Gantt from './components/Gantt'
import MemoriaFisica from './components/MemoriaFisica'
import Metricas from './components/Metricas'
import ReadyQueue from './components/ReadyQueue'
import RegistroEventos from './components/RegistroEventos'
import TablaPcbs from './components/TablaPcbs'
import TablasPaginas from './components/TablasPaginas'
import { useSimulacion } from './hooks/useSimulacion'

export default function App() {
  const sim = useSimulacion()
  const e = sim.estado

  return (
    <div className="layout">
      <aside>
        <h1>Simulador de SO</h1>
        <button onClick={() => sim.iniciar(ejemplos().then(([primero]) => primero.config))} disabled={sim.cargando}>
          Cargar ejemplo e iniciar
        </button>
        <button onClick={() => sim.paso()} disabled={!sim.id || sim.cargando || e?.terminada}>
          Paso
        </button>
        {sim.error && <p className="error" role="alert">{sim.error}</p>}
      </aside>
      <main>
        {e ? (
          <div className="dashboard">
            <Metricas tick={e.tick} metricas={e.metricas} pcbs={e.pcbs} />
            <Cpu cpu={e.cpu} />
            <ReadyQueue readyQueue={e.readyQueue} />
            <DispositivoIO io={e.io} />
            <Gantt gantt={e.gantt} tick={e.tick} />
            <MemoriaFisica frames={e.frames} memoria={e.memoria} />
            <TablasPaginas pcbs={e.pcbs} />
            <TablaPcbs pcbs={e.pcbs} />
            <RegistroEventos eventos={e.eventos} />
          </div>
        ) : (
          <p className="panel">Todavía no hay simulación.</p>
        )}
      </main>
    </div>
  )
}
