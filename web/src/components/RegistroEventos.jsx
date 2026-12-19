export default function RegistroEventos({ eventos = [] }) {
  return (
    <section className="panel ancho">
      <h2>Interrupciones</h2>
      {eventos.length ? (
        <ol className="eventos" tabIndex={0} aria-label="Registro de interrupciones">
          {[...eventos].reverse().map((e, i) => (
            <li key={eventos.length - i}>
              <span className="tick">tick {e.tick}</span>
              <strong>{e.tipo}</strong>
              {e.parametros != null && <code>{JSON.stringify(e.parametros)}</code>}
            </li>
          ))}
        </ol>
      ) : (
        <p className="vacio">Sin interrupciones todavía</p>
      )}
    </section>
  )
}
