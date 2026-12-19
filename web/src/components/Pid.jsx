import { colorProceso } from '../utils/colores'

// etiqueta "P1" con el color del proceso; la usan casi todos los bloques
export default function Pid({ pid }) {
  return (
    <span className="pid" style={{ '--color': colorProceso(pid) }}>
      P{pid}
    </span>
  )
}
