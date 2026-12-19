import { act, renderHook } from '@testing-library/react'
import * as api from '../api/simulador'
import { useSimulacion } from '../hooks/useSimulacion'
import estado from './estado.json'

vi.mock('../api/simulador')

const CONFIG = { memoria: 32, frameSize: 4, scheduler: 'FCFS', quantum: 3, programas: [] }

function errorHttp(status, mensaje, campos) {
  return Object.assign(new Error(mensaje), { status, campos })
}

beforeEach(() => {
  vi.resetAllMocks()
  api.crear.mockResolvedValue({ id: 'abc', estado: { ...estado, tick: 0 } })
  api.borrar.mockResolvedValue(null)
})

async function iniciado() {
  const hook = renderHook(() => useSimulacion())
  await act(() => hook.result.current.iniciar(CONFIG))
  return hook
}

test('iniciar crea la simulación y paso la avanza', async () => {
  const { result } = await iniciado()
  expect(api.crear).toHaveBeenCalledWith(CONFIG)
  expect(result.current.id).toBe('abc')
  expect(result.current.estado.tick).toBe(0)

  api.avanzar.mockResolvedValue(estado)
  await act(() => result.current.paso())
  expect(api.avanzar).toHaveBeenCalledWith('abc', 1)
  expect(result.current.estado.tick).toBe(17)
  expect(result.current.cargando).toBe(false)
})

test('reiniciar borra la simulación del servidor', async () => {
  const { result } = await iniciado()
  act(() => result.current.reiniciar())
  expect(api.borrar).toHaveBeenCalledWith('abc')
  expect(result.current.id).toBeNull()
  expect(result.current.estado).toBeNull()
})

test('un 404 marca la simulación vencida y reintentar usa la misma configuración', async () => {
  const { result } = await iniciado()
  api.avanzar.mockRejectedValue(errorHttp(404, 'La simulación no existe o venció'))
  await act(() => result.current.paso())
  expect(result.current.vencida).toBe(true)
  expect(result.current.error).toBe('La simulación no existe o venció')

  await act(() => result.current.reintentar())
  expect(api.crear).toHaveBeenCalledTimes(2)
  expect(api.crear).toHaveBeenLastCalledWith(CONFIG)
  expect(result.current.vencida).toBe(false)
  expect(result.current.error).toBeNull()
})

test('un 422 deja los errores por campo', async () => {
  const campos = { memoria: 'Tiene que ser menor o igual a 256' }
  api.crear.mockRejectedValue(errorHttp(422, 'memoria: Tiene que ser menor o igual a 256', campos))
  const { result } = renderHook(() => useSimulacion())
  await act(() => result.current.iniciar(CONFIG))
  expect(result.current.erroresCampos).toEqual(campos)
  expect(result.current.vencida).toBe(false)
})

test('si el pedido tarda más de 2 s avisa que el servidor se está despertando', async () => {
  vi.useFakeTimers()
  let responder
  api.crear.mockReturnValue(new Promise((r) => (responder = r)))
  const { result } = renderHook(() => useSimulacion())

  let pedido
  act(() => {
    pedido = result.current.iniciar(CONFIG)
  })
  act(() => vi.advanceTimersByTime(1999))
  expect(result.current.despertando).toBe(false)
  act(() => vi.advanceTimersByTime(1))
  expect(result.current.despertando).toBe(true)

  await act(async () => {
    responder({ id: 'abc', estado })
    await pedido
  })
  expect(result.current.despertando).toBe(false)
  vi.useRealTimers()
})
