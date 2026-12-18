import { useEffect, useRef, useState } from 'react'
import * as api from '../api/simulador'

export function useSimulacion() {
  const [id, setId] = useState(null)
  const [estado, setEstado] = useState(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(null)
  const [reproduciendo, setReproduciendo] = useState(false)
  const [velocidad, setVelocidad] = useState(500)
  // refs para que los manejadores del WebSocket y el cierre de página vean el valor actual
  const idRef = useRef(null)
  const wsRef = useRef(null)

  async function ejecutar(accion) {
    setCargando(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(e.message)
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
    setId(null)
    setEstado(null)
    setError(null)
  }

  // config puede ser un objeto o una promesa de uno (por ejemplo, el de /ejemplos)
  const iniciar = (config) => ejecutar(async () => {
    reiniciar()
    const creada = await api.crear(await config)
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
    if (!wsRef.current) {
      const ws = api.abrirWebSocket(idRef.current)
      ws.onmessage = (evento) => {
        const datos = JSON.parse(evento.data)
        if (datos.error) return setError(datos.error)
        setEstado(datos)
        if (datos.terminada) setReproduciendo(false)
      }
      ws.onerror = () => setError('Se cortó la conexión del modo reproducir')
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

  // al salir de la página (o desmontar) se borra la simulación del servidor
  useEffect(() => {
    addEventListener('pagehide', soltar)
    return () => {
      removeEventListener('pagehide', soltar)
      soltar()
    }
  }, [])   // sin dependencias: soltar solo usa refs

  return {
    id, estado, cargando, error, reproduciendo, velocidad, setVelocidad,
    iniciar, paso, correr, reiniciar, reproducir, pausar,
  }
}
