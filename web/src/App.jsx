import { useState } from 'react'
import * as api from './api/simulador'
import Comparador from './components/Comparador'
import Controles from './components/Controles'
import Cpu from './components/Cpu'
import DispositivoIO from './components/DispositivoIO'
import Gantt from './components/Gantt'
import MemoriaFisica from './components/MemoriaFisica'
import Metricas from './components/Metricas'
import PanelConfig from './components/PanelConfig'
import ReadyQueue from './components/ReadyQueue'
import RegistroEventos from './components/RegistroEventos'
import TablaPcbs from './components/TablaPcbs'
import TablasPaginas from './components/TablasPaginas'
import { useSimulacion } from './hooks/useSimulacion'

export default function App() {
  const sim = useSimulacion()
  const e = sim.estado
  const [comparacion, setComparacion] = useState(null) // { cargando } | { resultados } | { error }

  async function comparar(config, otroScheduler) {
    setComparacion({ cargando: true })
    try {
      const resultados = await Promise.all(
        [config.scheduler, otroScheduler].map(async (scheduler) => {
          const { id } = await api.crear({ ...config, scheduler })
          const estado = await api.correr(id)
          api.borrar(id).catch(() => {}) // si falla, el servidor igual la borra al vencer
          return { scheduler, estado }
        }),
      )
      setComparacion({ resultados })
    } catch (error) {
      setComparacion({ error: error.message })
    }
  }

  return (
    <div className="layout">
      <aside>
        <h1>Simulador de SO</h1>
        <Controles sim={sim} />
        {/* los 422 se muestran al lado de cada campo del panel */}
        {sim.error && !sim.erroresCampos && (
          <div role="alert">
            <p className="error">{sim.error}</p>
            {sim.vencida && <button onClick={sim.reintentar}>Reiniciar con la misma configuración</button>}
          </div>
        )}
        <PanelConfig
          onIniciar={(config) => {
            setComparacion(null)
            sim.iniciar(config)
          }}
          onComparar={comparar}
          erroresServidor={sim.erroresCampos}
          enCurso={sim.id != null}
          cargando={sim.cargando}
        />
      </aside>
      <main>
        {comparacion ? (
          <Comparador comparacion={comparacion} onCerrar={() => setComparacion(null)} />
        ) : e ? (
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
          <p className="panel" role="status">
            {sim.despertando ? 'Despertando el servidor… (puede tardar hasta un minuto)' : 'Todavía no hay simulación.'}
          </p>
        )}
      </main>
    </div>
  )
}
