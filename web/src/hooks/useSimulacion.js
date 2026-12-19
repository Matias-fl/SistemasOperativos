import { useEffect, useRef, useState } from 'react'
import * as api from '../api/simulador'

export function useSimulacion() {
  const [id, setId] = useState(null)
  const [estado, setEstado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(null)
  const [erroresCampos, setErroresCampos] = useState(null) // 422 del backend, por campo
  const [reproduciendo, setReproduciendo] = useState(false)
  const [velocidad, setVelocidad] = useState(500)
  const [porTimer, setPorTimer] = useState(false) // plan B: el WebSocket falló y se reproduce llamando a paso
  const [vencida, setVencida] = useState(false) // el backend respondió 404: se ofrece reiniciar con la misma configuración
  const [despertando, setDespertando] = useState(false)
  // refs para que los manejadores del WebSocket y el cierre de página vean el valor actual
  const idRef = useRef(null)
  const wsRef = useRef(null)
  const configRef = useRef(null)

  function fallo(e) {
    setError(e.message)
    setErroresCampos(e.campos ?? null)
    setVencida(e.status === 404)
  }

  async function ejecutar(accion) {
    setCargando(true)
    setError(null)
    setErroresCampos(null)
    setVencida(false)
    // el plan gratis del hosting duerme el servidor: el primer pedido puede tardar medio minuto
    const aviso = setTimeout(() => setDespertando(true), 2000)
    try {
      await accion()
    } catch (e) {
      fallo(e)
    } finally {
      clearTimeout(aviso)
      setDespertando(false)
      setCargando(false)
    }
  }

  function cerrarWebSocket() {
    wsRef.current?.close()
    wsRef.current = null
    setReproduciendo(false)
  }

  function soltar() {
    cerrarWebSocket()
    if (idRef.current) api.borrar(idRef.current).catch(() => {}) // si ya venció no importa
    idRef.current = null
  }

  const reiniciar = () => {
    soltar()
    setPorTimer(false)
    setId(null)
    setEstado(null)
    setError(null)
    setVencida(false)
  }

  const iniciar = (config) =>
    ejecutar(async () => {
      reiniciar()
      configRef.current = config
      const creada = await api.crear(config)
      idRef.current = creada.id
      setId(creada.id)
      setEstado(creada.estado)
    })

  const paso = (n = 1) => ejecutar(async () => setEstado(await api.avanzar(idRef.current, n)))
  const correr = () => ejecutar(async () => setEstado(await api.correr(idRef.current)))
  const reintentar = () => iniciar(configRef.current)

  function enviar(mensaje) {
    const ws = wsRef.current
    const texto = JSON.stringify(mensaje)
    // send() falla mientras conecta: se manda apenas abre, en el mismo orden
    if (ws.readyState === WebSocket.CONNECTING) ws.addEventListener('open', () => ws.send(texto), { once: true })
    else ws.send(texto)
  }

  function reproducir() {
    if (porTimer) return setReproduciendo(true)
    if (!wsRef.current) {
      const ws = api.abrirWebSocket(idRef.current)
      ws.onmessage = (evento) => {
        const datos = JSON.parse(evento.data)
        if (datos.error) return setError(datos.error)
        setEstado(datos)
        if (datos.terminada) setReproduciendo(false)
      }
      ws.onerror = () => {
        if (wsRef.current !== ws) return
        wsRef.current = null // así el onclose que sigue no corta la reproducción
        setPorTimer(true)
      }
      ws.onclose = (evento) => {
        if (evento.code === 4404) fallo({ message: evento.reason, status: 404 }) // la simulación venció
        if (wsRef.current === ws) cerrarWebSocket()
      }
      wsRef.current = ws
    }
    enviar({ accion: 'play', velocidad })
    setReproduciendo(true)
  }

  function pausar() {
    if (wsRef.current) enviar({ accion: 'pausa' })
    setReproduciendo(false)
  }

  // durante la reproducción, un play nuevo cambia la velocidad sin cerrar el canal
  function cambiarVelocidad(ms) {
    setVelocidad(ms)
    if (reproduciendo && wsRef.current) enviar({ accion: 'play', velocidad: ms })
  }

  // plan B: un paso por vez, el siguiente recién cuando llega el estado anterior (nunca se encimen pedidos)
  useEffect(() => {
    if (!porTimer || !reproduciendo || estado?.terminada) return
    const idActual = idRef.current
    const timer = setTimeout(() => {
      api
        .avanzar(idActual)
        .then((nuevo) => {
          if (idRef.current !== idActual) return // descarta respuestas de una simulación ya reiniciada
          setEstado(nuevo)
          if (nuevo.terminada) setReproduciendo(false)
        })
        .catch((e) => {
          fallo(e)
          setReproduciendo(false)
        })
    }, velocidad)
    return () => clearTimeout(timer)
  }, [porTimer, reproduciendo, velocidad, estado])

  // al salir de la página (o desmontar) se borra la simulación del servidor
  useEffect(() => {
    addEventListener('pagehide', soltar)
    return () => {
      removeEventListener('pagehide', soltar)
      soltar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- soltar solo usa refs: alcanza con registrarlo una vez
  }, [])

  return {
    id,
    estado,
    cargando,
    error,
    erroresCampos,
    vencida,
    despertando,
    reproduciendo,
    velocidad,
    cambiarVelocidad,
    iniciar,
    paso,
    correr,
    reiniciar,
    reintentar,
    reproducir,
    pausar,
  }
}
