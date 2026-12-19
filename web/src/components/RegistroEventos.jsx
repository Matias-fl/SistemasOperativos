// qué hace el handler de cada interrupción en so.py, contado en una frase
const EXPLICACION = {
  '#NEW': ([programa]) =>
    `El kernel creó el PCB de ${programa}, le armó una tabla de páginas vacía (se carga por demanda) y lo puso a correr si la CPU estaba libre, o en la ready queue.`,
  '#KILL': () =>
    'El proceso terminó: el kernel liberó sus frames, lo sacó de la tabla de PCB y despachó al siguiente de la ready queue.',
  '#IO_IN': () =>
    'El proceso pidió entrada/salida: pasó a Waiting, entró a la cola del dispositivo y la CPU tomó al siguiente de la ready queue.',
  '#IO_OUT': (dispositivo) =>
    `El dispositivo ${dispositivo} terminó: el proceso vuelve a la CPU si está libre o a la ready queue (con prioridad expropiativa puede desalojar al que corre).`,
  '#TIMEOUT': () =>
    'Se agotó el quantum: si había otro proceso listo, el que corría volvió al final de la ready queue y entró el siguiente.',
  '#PAGE_FAULT': (pagina) =>
    `La página ${pagina} no estaba en memoria: el kernel consiguió un frame (uno libre o el de una víctima), cargó la página y actualizó la tabla de páginas y la TLB.`,
}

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
              {EXPLICACION[e.tipo] && <span className="explicacion">{EXPLICACION[e.tipo](e.parametros)}</span>}
            </li>
          ))}
        </ol>
      ) : (
        <p className="vacio">Sin interrupciones todavía</p>
      )}
    </section>
  )
}
