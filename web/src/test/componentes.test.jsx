import { fireEvent, render, screen, within } from '@testing-library/react'
import * as api from '../api/simulador'
import Comparador from '../components/Comparador'
import Controles from '../components/Controles'
import Cpu from '../components/Cpu'
import DispositivoIO from '../components/DispositivoIO'
import Gantt from '../components/Gantt'
import MemoriaFisica from '../components/MemoriaFisica'
import Metricas from '../components/Metricas'
import PanelConfig from '../components/PanelConfig'
import ReadyQueue from '../components/ReadyQueue'
import RegistroEventos from '../components/RegistroEventos'
import TablaPcbs from '../components/TablaPcbs'
import TablasPaginas from '../components/TablasPaginas'
import e from './estado.json' // estado real del ejemplo FCFS en el tick 17

vi.mock('../api/simulador')

test('Metricas: tick, CPU, page faults, terminados y turnaround promedio', () => {
  render(<Metricas tick={e.tick} metricas={e.metricas} pcbs={e.pcbs} />)
  for (const valor of ['17', '100%', '5', '1 de 3', '11.0']) expect(screen.getByText(valor)).toBeTruthy()
})

test('Cpu: proceso, PC e IR; libre si no hay proceso', () => {
  const { unmount } = render(<Cpu cpu={e.cpu} />)
  expect(screen.getByText('P1')).toBeTruthy()
  expect(screen.getByText('PC').nextSibling.textContent).toBe('4')
  expect(screen.getByText('IR').nextSibling.textContent).toBe('CPU')
  unmount()
  render(<Cpu />)
  expect(screen.getByText(/Libre/)).toBeTruthy()
})

test('ReadyQueue: PIDs en orden o vacía', () => {
  const { unmount } = render(<ReadyQueue readyQueue={[3, 1]} />)
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['P3', 'P1'])
  unmount()
  render(<ReadyQueue readyQueue={e.readyQueue} />)
  expect(screen.getByText('Vacía')).toBeTruthy()
})

test('DispositivoIO: proceso en uso y cola vacía', () => {
  render(<DispositivoIO io={e.io} />)
  expect(screen.getByText('P3')).toBeTruthy()
  expect(screen.getByText('Nadie')).toBeTruthy()
})

test('MemoriaFisica: los frames libres dicen "Libre", no solo cambian de color', () => {
  render(<MemoriaFisica frames={e.frames} memoria={e.memoria} />)
  expect(screen.getAllByText('Libre')).toHaveLength(5)
  expect(screen.getByText('P3 · página 1')).toBeTruthy()
})

test('TablasPaginas: frame de cada página o guion si no está cargada', () => {
  render(<TablasPaginas pcbs={e.pcbs} />)
  const [p1] = screen.getAllByRole('table')
  const celdas = within(p1)
    .getAllByRole('row')
    .slice(1)
    .map((fila) => fila.textContent)
  expect(celdas).toEqual(['00', '1—', '2—'])
})

test('Gantt: una columna por tick, el estado en cada celda y el tick actual marcado', () => {
  render(<Gantt gantt={e.gantt} tick={e.tick} />)
  expect(screen.getAllByRole('columnheader')).toHaveLength(e.tick + 1) // "Proceso" + un tick por columna
  expect(screen.getByTitle('P2, tick 3: Running').textContent).toBe('-')
  expect(screen.getByTitle('P3, tick 16: Waiting').className).toContain('actual')
})

test('TablaPcbs: una fila por proceso con estado, páginas cargadas y turnaround', () => {
  render(<TablaPcbs pcbs={e.pcbs} />)
  const filas = screen.getAllByRole('row').slice(1)
  expect(filas).toHaveLength(3)
  expect(within(filas[1]).getByText('Terminated')).toBeTruthy()
  expect(within(filas[1]).getByText('11')).toBeTruthy()
  expect(within(filas[2]).getByText('2 de 2')).toBeTruthy()
})

test('RegistroEventos: la interrupción más nueva arriba', () => {
  render(<RegistroEventos eventos={e.eventos} />)
  expect(screen.getAllByRole('listitem')[0].textContent).toContain('#IO_IN')
})

test('los componentes muestran un vacío claro si falta el dato', () => {
  render(
    <>
      <Gantt />
      <MemoriaFisica />
      <TablaPcbs />
      <RegistroEventos />
    </>,
  )
  for (const texto of [
    'Todavía no pasó ningún tick',
    'Sin datos de memoria',
    'No hay procesos',
    'Sin interrupciones todavía',
  ])
    expect(screen.getByText(texto)).toBeTruthy()
})

test('Controles: con la simulación terminada no se puede avanzar', () => {
  const sim = { id: 'abc', estado: { ...e, terminada: true }, cargando: false, reproduciendo: false, velocidad: 500 }
  render(<Controles sim={sim} />)
  for (const nombre of ['Paso', 'Reproducir', 'Correr hasta el final'])
    expect(screen.getByRole('button', { name: nombre }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Reiniciar' }).disabled).toBe(false)
})

test('PanelConfig: con scheduler de prioridad exige prioridad y no envía', () => {
  api.ejemplos.mockResolvedValue([])
  localStorage.clear()
  const onIniciar = vi.fn()
  render(<PanelConfig onIniciar={onIniciar} enCurso={false} cargando={false} />)
  fireEvent.change(screen.getByLabelText('Scheduler'), { target: { value: 'PrEx' } })
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar' }))
  expect(screen.getByText(/Obligatoria con este scheduler/)).toBeTruthy()
  expect(onIniciar).not.toHaveBeenCalled()
})

test('RegistroEventos: cada interrupción trae la frase de qué hizo el kernel', () => {
  render(<RegistroEventos eventos={e.eventos} />)
  expect(screen.getAllByRole('listitem')[0].textContent).toContain('pidió entrada/salida')
  expect(screen.getAllByText(/La página 1 no estaba en memoria/)).toHaveLength(2)
})

test('Comparador: una columna por scheduler con su Gantt', () => {
  const comparacion = {
    resultados: [
      { scheduler: 'FCFS', estado: e },
      { scheduler: 'SJF', estado: e },
    ],
  }
  render(<Comparador comparacion={comparacion} onCerrar={() => {}} />)
  expect(screen.getByRole('heading', { name: 'FCFS' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'SJF (ráfaga más corta)' })).toBeTruthy()
  expect(screen.getAllByRole('region', { name: 'Diagrama de Gantt' })).toHaveLength(2)
})
