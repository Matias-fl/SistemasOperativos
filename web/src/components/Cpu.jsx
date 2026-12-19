import Pid from './Pid'

export default function Cpu({ cpu }) {
  return (
    <section className="panel">
      <h2>CPU</h2>
      {cpu?.pid == null ? (
        <p className="vacio">Libre (ningún proceso corriendo)</p>
      ) : (
        <dl className="datos">
          <dt>Proceso</dt>
          <dd>
            <Pid pid={cpu.pid} />
          </dd>
          <dt>PC</dt>
          <dd>{cpu.pc}</dd>
          {/* el IR se limpia en cada cambio de contexto: vacío hasta el primer fetch del proceso */}
          <dt>IR</dt>
          <dd>{cpu.ir ?? '—'}</dd>
        </dl>
      )}
    </section>
  )
}
