const VELOCIDADES = [1000, 500, 200, 50] // ms por tick; el backend acepta como mínimo 50

export default function Controles({ sim }) {
  const terminada = sim.estado?.terminada
  // sin simulación, terminada o con un pedido en curso no se puede avanzar; reproduciendo, Paso y Correr duplicarían ticks
  const sinAvance = !sim.id || terminada || sim.cargando
  const ocupado = sinAvance || sim.reproduciendo

  return (
    <div className="controles" role="group" aria-label="Controles de la simulación">
      <p>
        Tick actual: <strong>{sim.estado?.tick ?? '—'}</strong>
        {terminada && ' (terminada)'}
      </p>
      <button onClick={sim.reiniciar} disabled={!sim.id}>
        Reiniciar
      </button>
      <button onClick={() => sim.paso()} disabled={ocupado}>
        Paso
      </button>
      {sim.reproduciendo ? (
        <button onClick={sim.pausar}>Pausar</button>
      ) : (
        <button onClick={sim.reproducir} disabled={sinAvance}>
          Reproducir
        </button>
      )}
      <button onClick={sim.correr} disabled={ocupado}>
        Correr hasta el final
      </button>
      <label>
        Velocidad{' '}
        <select value={sim.velocidad} onChange={(ev) => sim.cambiarVelocidad(Number(ev.target.value))}>
          {VELOCIDADES.map((ms) => (
            <option key={ms} value={ms}>
              {ms} ms por tick
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
