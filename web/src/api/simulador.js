// Único lugar que conoce las URLs del backend.
// En desarrollo /api pasa por el proxy de Vite; en producción VITE_API_URL apunta al backend publicado.
const BASE = import.meta.env.VITE_API_URL ?? '/api'

function mensajeDeError(datos, status) {
  const detalle = datos?.detail
  if (typeof detalle === 'string') return detalle
  if (Array.isArray(detalle)) {
    // 422: [{loc: ["body", "programas", 0, "nombre"], msg}] -> "programas.0.nombre: msg"
    return detalle.map((e) => `${e.loc.slice(1).join('.')}: ${e.msg}`).join('\n')
  }
  return `Error ${status} del servidor`
}

async function pedir(ruta, opciones = {}) {
  let respuesta
  try {
    respuesta = await fetch(BASE + ruta, { headers: { 'Content-Type': 'application/json' }, ...opciones })
  } catch {
    throw new Error('No se pudo conectar con el servidor')
  }
  if (respuesta.status === 204) return null
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const error = new Error(mensajeDeError(datos, respuesta.status))
    error.status = respuesta.status
    // 422: además, cada mensaje por campo ("programas.0.nombre"; "" si es de toda la configuración)
    if (Array.isArray(datos?.detail))
      error.campos = Object.fromEntries(datos.detail.map((e) => [e.loc.slice(1).join('.'), e.msg]))
    throw error
  }
  return datos
}

export const crear = (config) => pedir('/simulaciones', { method: 'POST', body: JSON.stringify(config) })
export const consultar = (id) => pedir(`/simulaciones/${id}`)
export const avanzar = (id, n = 1) => pedir(`/simulaciones/${id}/paso?n=${n}`, { method: 'POST' })
export const correr = (id) => pedir(`/simulaciones/${id}/correr`, { method: 'POST' })
// keepalive: el pedido sigue aunque se esté cerrando la página
export const borrar = (id) => pedir(`/simulaciones/${id}`, { method: 'DELETE', keepalive: true })
export const ejemplos = () => pedir('/ejemplos')

export function abrirWebSocket(id) {
  const url = new URL(`${BASE}/simulaciones/${id}/ws`, location.href)
  url.protocol = url.protocol.replace('http', 'ws') // http -> ws, https -> wss
  return new WebSocket(url)
}
