import Pid from './Pid'

export default function DispositivoIO({ io }) {
  const cola = io?.cola ?? []
  return (
    <section className="panel">
      <h2>Dispositivo de I/O</h2>
      <dl className="datos">
        <dt>En uso</dt>
        <dd>{io?.pid == null ? <span className="vacio">Libre</span> : <Pid pid={io.pid} />}</dd>
        <dt>En espera</dt>
        <dd>
          {cola.length ? (
            <ol className="cola">
              {cola.map((pid) => (
                <li key={pid}>
                  <Pid pid={pid} />
                </li>
              ))}
            </ol>
          ) : (
            <span className="vacio">Nadie</span>
          )}
        </dd>
      </dl>
    </section>
  )
}
