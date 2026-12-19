import Pid from './Pid'

export default function ReadyQueue({ readyQueue = [] }) {
  return (
    <section className="panel">
      <h2>Ready queue</h2>
      {readyQueue.length ? (
        <ol className="cola">
          {readyQueue.map((pid) => (
            <li key={pid}>
              <Pid pid={pid} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="vacio">Vacía</p>
      )}
    </section>
  )
}
