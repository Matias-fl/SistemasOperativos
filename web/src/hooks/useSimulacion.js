import { useEffect, useRef, useState } from 'react'
import * as api from '../api/simulador'

export function useSimulacion() {
  const [id, setId] = useState(null)
  const [estado, setEstado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(null)
  const [erroresCampos, setErroresCampos] = useState(null)   // 422 del backend, por campo
  const [reproduciendo, setReproduciendo] = useState(false)
  const [velocidad, setVelocidad] = useState(500)
  const [porTimer, setPorTimer] = useState(false)   // plan B: el WebSocket falló y se reproduce llamando a paso
  // refs para que los manejadores del WebSocket y el cierre de página vean el valor actual
  const idRef = useRef(null)
  const wsRef = useRef(null)

  async function ejecutar(accion) {
    setCargando(true)
    setError(null)
    setErroresCampos(null)
    try {
      await accion()
    } catch (e) {
      setError(e.message)
      setErroresCampos(e.campos ?? null)
    } finally {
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
    if (idRef.current) api.borrar(idRef.current).catch(() => {})   // si ya venció no importa
    idRef.current = null
  }

  const reiniciar = () => {
    soltar()
    setPorTimer(false)
    setId(null)
    setEstado(null)
    setError(null)
  }

  const iniciar = (config) => ejecutar(async () => {
    reiniciar()
    const creada = await api.crear(config)
    idRef.current = creada.id
    setId(creada.id)
    setEstado(creada.estado)
  })

  const paso = (n = 1) => ejecutar(async () => setEstado(await api.avanzar(idRef.current, n)))
  const correr = () => ejecutar(async () => setEstado(await api.correr(idRef.current)))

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
        wsRef.current = null   // así el onclose que sigue no corta la reproducción
        setPorTimer(true)
      }
      ws.onclose = () => {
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
    if (!porTimer || !reproduciendo) return
    if (estado?.terminada) return setReproduciendo(false)
    const idActual = idRef.current
    const timer = setTimeout(() => {
      api.avanzar(idActual)
        .then((nuevo) => idRef.current === idActual && setEstado(nuevo))   // descarta respuestas de una simulación ya reiniciada
        .catch((e) => {
          setError(e.message)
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
  }, [])   // sin dependencias: soltar solo usa refs

  return {
    id, estado, cargando, error, erroresCampos, reproduciendo, velocidad, cambiarVelocidad,
    iniciar, paso, correr, reiniciar, reproducir, pausar,
  }
}
