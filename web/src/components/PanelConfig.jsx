import { useEffect, useState } from 'react'
import { ejemplos as pedirEjemplos } from '../api/simulador'
import { SCHEDULERS } from '../utils/schedulers'

const GUARDADA = 'configuracion'
const INICIAL = {
  memoria: 32,
  frameSize: 4,
  scheduler: 'FCFS',
  quantum: 3,
  programas: [{ nombre: 'prg1.exe', prioridad: null, instrucciones: [{ tipo: 'CPU', cantidad: 3 }] }],
}
const VICTIMAS = { FIFO: 'FIFO', LRU: 'LRU (menos usada recientemente)', SC: 'Segunda oportunidad' }

function cargarGuardada() {
  try {
    return JSON.parse(localStorage.getItem(GUARDADA)) ?? INICIAL
  } catch {
    return INICIAL // JSON roto en el navegador: se arranca de cero
  }
}

// mismas claves que el loc de los 422 del backend ("programas.0.nombre"), así se muestran en el mismo lugar
function validar(config) {
  const errores = {}
  if (!config.programas.length) errores.programas = 'Tiene que haber al menos un programa'
  config.programas.forEach((p, i) => {
    if (config.programas.findIndex((otro) => otro.nombre === p.nombre) !== i)
      errores[`programas.${i}.nombre`] = 'Nombre repetido'
    if (!p.instrucciones.length) errores[`programas.${i}.instrucciones`] = 'Tiene que tener al menos una instrucción'
    if (config.scheduler.startsWith('Pr') && p.prioridad == null)
      errores[`programas.${i}.prioridad`] = 'Obligatoria con este scheduler'
  })
  return errores
}

const numero = (valor) => (valor === '' ? '' : Number(valor)) // vacío se manda tal cual y el backend lo marca

// intercambia el elemento i con el de al lado; fuera de rango no cambia nada
function mover(lista, i, delta) {
  const j = i + delta
  if (j < 0 || j >= lista.length) return lista
  const copia = [...lista]
  ;[copia[i], copia[j]] = [copia[j], copia[i]]
  return copia
}

export default function PanelConfig({ onIniciar, onComparar, erroresServidor, enCurso, cargando }) {
  const [config, setConfig] = useState(cargarGuardada)
  const [otroScheduler, setOtroScheduler] = useState('RR')
  const [erroresLocales, setErroresLocales] = useState({})
  const [ejemplos, setEjemplos] = useState(null) // null mientras el servidor no respondió
  const errores = { ...erroresServidor, ...erroresLocales }

  useEffect(() => {
    pedirEjemplos()
      .then(setEjemplos)
      .catch(() => setEjemplos([])) // sin ejemplos el selector queda deshabilitado
  }, [])
  useEffect(() => localStorage.setItem(GUARDADA, JSON.stringify(config)), [config])

  const cambiar = (cambios) => setConfig((c) => ({ ...c, ...cambios }))
  const cambiarProgramas = (fn) => setConfig((c) => ({ ...c, programas: fn(c.programas) }))
  const cambiarPrograma = (i, cambios) =>
    cambiarProgramas((ps) => ps.map((p, k) => (k === i ? { ...p, ...cambios } : p)))
  const cambiarInstrucciones = (i, fn) =>
    cambiarProgramas((ps) => ps.map((p, k) => (k === i ? { ...p, instrucciones: fn(p.instrucciones) } : p)))

  function iniciar(ev) {
    ev.preventDefault()
    const encontrados = validar(config)
    setErroresLocales(encontrados)
    if (!Object.keys(encontrados).length) onIniciar(config)
  }

  // la misma carga con los dos schedulers: las dos configuraciones tienen que ser válidas
  function comparar() {
    const encontrados = { ...validar(config), ...validar({ ...config, scheduler: otroScheduler }) }
    setErroresLocales(encontrados)
    if (!Object.keys(encontrados).length) onComparar(config, otroScheduler)
  }

  const errorDe = (campo) => errores[campo] && <span className="error"> {errores[campo]}</span>
  const { memoria, frameSize } = config
  const calculable = memoria > 0 && frameSize > 0

  return (
    <form className="config" onSubmit={iniciar} noValidate>
      <h2>Configuración</h2>
      <label>
        Ejemplo{' '}
        <select value="" disabled={!ejemplos?.length} onChange={(ev) => setConfig(ejemplos[ev.target.value].config)}>
          <option value="" disabled>
            {ejemplos
              ? ejemplos.length
                ? 'Elegí un ejemplo…'
                : 'No se pudieron cargar los ejemplos'
              : 'Conectando con el servidor…'}
          </option>
          {ejemplos?.map((ej, i) => (
            <option key={ej.nombre} value={i}>
              {ej.nombre}
            </option>
          ))}
        </select>
      </label>

      <label>
        Memoria (celdas){' '}
        <input type="number" min="1" value={memoria} onChange={(ev) => cambiar({ memoria: numero(ev.target.value) })} />
        {errorDe('memoria')}
      </label>
      <label>
        Tamaño de frame{' '}
        <input
          type="number"
          min="1"
          value={frameSize}
          onChange={(ev) => cambiar({ frameSize: numero(ev.target.value) })}
        />
        {errorDe('frameSize')}
      </label>
      {calculable && (
        <p className="ayuda">
          {Math.floor(memoria / frameSize)} frames · {memoria % frameSize} celdas desperdiciadas
        </p>
      )}
      <label>
        Scheduler{' '}
        <select value={config.scheduler} onChange={(ev) => cambiar({ scheduler: ev.target.value })}>
          {Object.entries(SCHEDULERS).map(([valor, nombre]) => (
            <option key={valor} value={valor}>
              {nombre}
            </option>
          ))}
        </select>
      </label>
      <label>
        Quantum{' '}
        <input
          type="number"
          min="1"
          value={config.quantum}
          disabled={config.scheduler !== 'RR'}
          onChange={(ev) => cambiar({ quantum: numero(ev.target.value) })}
        />
        {errorDe('quantum')}
      </label>
      <label>
        Selección de víctima{' '}
        <select value={config.victima ?? 'FIFO'} onChange={(ev) => cambiar({ victima: ev.target.value })}>
          {Object.entries(VICTIMAS).map(([valor, nombre]) => (
            <option key={valor} value={valor}>
              {nombre}
            </option>
          ))}
        </select>
      </label>

      <h3>Programas</h3>
      {errorDe('programas')}
      {config.programas.map((p, i) => (
        <fieldset key={i} className="programa">
          <legend>Programa {i + 1}</legend>
          <label>
            Nombre <input value={p.nombre} onChange={(ev) => cambiarPrograma(i, { nombre: ev.target.value })} />
            {errorDe(`programas.${i}.nombre`)}
          </label>
          <label>
            Prioridad (0 es la más alta){' '}
            <input
              type="number"
              min="0"
              max="5"
              value={p.prioridad ?? ''}
              onChange={(ev) =>
                cambiarPrograma(i, { prioridad: ev.target.value === '' ? null : Number(ev.target.value) })
              }
            />
            {errorDe(`programas.${i}.prioridad`)}
          </label>
          <ol className="instrucciones">
            {p.instrucciones.map((ins, j) => (
              <li key={j}>
                {ins.tipo === 'CPU' ? (
                  <label>
                    CPU ×{' '}
                    <input
                      type="number"
                      min="1"
                      value={ins.cantidad}
                      onChange={(ev) =>
                        cambiarInstrucciones(i, (is) =>
                          is.map((x, k) => (k === j ? { ...x, cantidad: numero(ev.target.value) } : x)),
                        )
                      }
                    />
                  </label>
                ) : (
                  <span>IO</span>
                )}
                <button
                  type="button"
                  aria-label={`Subir instrucción ${j + 1} de ${p.nombre}`}
                  onClick={() => cambiarInstrucciones(i, (is) => mover(is, j, -1))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Bajar instrucción ${j + 1} de ${p.nombre}`}
                  onClick={() => cambiarInstrucciones(i, (is) => mover(is, j, 1))}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Borrar instrucción ${j + 1} de ${p.nombre}`}
                  onClick={() => cambiarInstrucciones(i, (is) => is.filter((_, k) => k !== j))}
                >
                  ✕
                </button>
                {errorDe(`programas.${i}.instrucciones.${j}.cantidad`)}
              </li>
            ))}
          </ol>
          {errorDe(`programas.${i}.instrucciones`)}
          <div className="botones">
            <button
              type="button"
              onClick={() => cambiarInstrucciones(i, (is) => [...is, { tipo: 'CPU', cantidad: 1 }])}
            >
              + CPU
            </button>
            <button type="button" onClick={() => cambiarInstrucciones(i, (is) => [...is, { tipo: 'IO' }])}>
              + IO
            </button>
            <button type="button" onClick={() => cambiarProgramas((ps) => ps.filter((_, k) => k !== i))}>
              Quitar programa
            </button>
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        onClick={() =>
          cambiarProgramas((ps) => [
            ...ps,
            { nombre: `prg${ps.length + 1}.exe`, prioridad: null, instrucciones: [{ tipo: 'CPU', cantidad: 1 }] },
          ])
        }
      >
        Agregar programa
      </button>

      {errorDe('')}
      {enCurso && (
        <p className="ayuda">Hay una simulación en curso: los cambios se aplican al reiniciar con “Iniciar”.</p>
      )}
      <button type="submit" disabled={cargando}>
        Iniciar
      </button>
      <div className="botones">
        <label>
          Comparar con{' '}
          <select value={otroScheduler} onChange={(ev) => setOtroScheduler(ev.target.value)}>
            {Object.entries(SCHEDULERS).map(([valor, nombre]) => (
              <option key={valor} value={valor}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={comparar}>
          Comparar
        </button>
      </div>
    </form>
  )
}
