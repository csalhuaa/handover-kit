import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { InboxItem, StateResponse } from '../../../src/ui/contract';
import { useUltimaEjecucion } from '../acciones';
import { useDatos } from '../datos';
import { corto, fechaBuild, hace, plural } from '../format';
import { ESTADO_DOC, situacion, TITULO_MARCA } from '../folios';
import { Fila, FilaKit, Nota, useSeleccion } from '../pendientes';
import { irA } from '../router';

const MAX_POR_GRUPO = 5;

/** El número y su sustantivo no se separan al cortar la línea. */
const unido = (texto: string): string => texto.replace(' ', '\u00a0');

export function veredicto(s: StateResponse['seal']): string {
  const observaciones = s.errors + s.warnings;
  if (s.readyToSign) return 'La aceptación está completa: puedes firmar el acta';
  if (s.state === 'blocked') return `No puedes entregar: ${unido(plural(s.blocking, 'error bloquea', 'errores bloquean'))} la entrega`;
  if (s.state === 'observations') return `Puedes entregar, pero ${observaciones === 1 ? 'queda' : 'quedan'} ${unido(plural(observaciones, 'observación', 'observaciones'))} por cerrar`;
  return 'Todo está en orden: puedes entregar';
}

function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

export function Mesa() {
  const { state, items, error, cargando, recargar } = useDatos();
  const ahora = useAhora();
  const [ultima, cerrarUltima] = useUltimaEjecucion();
  const humanos = items.filter((i) => i.owner === 'human');
  const agente = items.filter((i) => i.owner === 'agent');
  const kit = items.filter((i) => i.owner === 'kit');
  const visibles = [...humanos.slice(0, MAX_POR_GRUPO), ...agente.slice(0, MAX_POR_GRUPO)];
  const sel = useSeleccion(visibles);

  const grupo = (id: string, titulo: string, texto: string, vacio: string, lista: InboxItem[], dueno: 'human' | 'agent') => {
    const mostrados = lista.slice(0, MAX_POR_GRUPO);
    return (
      <section class="grupo" aria-labelledby={id}>
        <h2 id={id}>{titulo}<span class="n-grupo">{lista.length}</span></h2>
        <p>{lista.length ? texto : vacio}</p>
        {lista.length > 0 && (
          <ul class="filas" role="listbox" aria-label={dueno === 'human' ? 'Pendientes tuyos' : 'Pendientes del agente'} onKeyDown={sel.teclas}>
            {mostrados.map((it) => (
              <Fragment key={it.id}>
                <Fila item={it} elegido={sel.elegido === it.id} alElegir={sel.elegir} />
                {sel.angosto && sel.actual?.id === it.id && (
                  <li role="none" class="nota-en-fila"><Nota item={it} /></li>
                )}
              </Fragment>
            ))}
          </ul>
        )}
        {lista.length > mostrados.length && (
          <p class="mas"><button class="enlace" type="button" onClick={() => irA('bandeja', { owner: dueno })}>
            {`Ver ${lista.length - mostrados.length === 1 ? 'el pendiente restante' : `los ${lista.length - mostrados.length} pendientes restantes`} en la bandeja`}
          </button></p>
        )}
      </section>
    );
  };

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int">
          {error && (
            <div class="error" role="alert">
              <p>{error}</p>
              <button class="boton sec" type="button" onClick={recargar}>Reintentar</button>
            </div>
          )}
          {ultima && (
            <div class={`resultado ${ultima.estado}`} role="status">
              <span>{ultima.estado === 'ok' ? `${ultima.label}: terminó bien.` : `${ultima.label}: terminó con error. Revisa la salida.`}</span>
              <button class="enlace" type="button" onClick={cerrarUltima}>Cerrar aviso</button>
            </div>
          )}
          {!state && cargando && <p class="producto">Leyendo el expediente…</p>}
          {state && (
            <>
              <p class="producto">{state.product.name} v{state.product.version}{state.product.client ? `, entrega a ${state.product.client}` : ''}</p>
              <h1>{veredicto(state.seal)}</h1>
              <div class="anclaje">
                {state.seal.deliveredCommit ? <span>Commit entregado <code>{corto(state.seal.deliveredCommit)}</code></span> : <span>Todavía no hay commit entregado</span>}
                {state.seal.sameCodeTree === true && <span class="ok">El código no cambió desde entonces</span>}
                {state.seal.sameCodeTree === false && <span class="deriva">El código cambió después del commit entregado{state.seal.head ? <> (ahora <code>{corto(state.seal.head)}</code>)</> : null}</span>}
                {state.seal.blocking > 0 && <span class="deriva">{state.seal.blocking} {state.seal.blocking === 1 ? 'impediría' : 'impedirían'} la versión final</span>}
                {state.seal.dirty && <span class="deriva">Hay cambios sin confirmar fuera de docs/handover</span>}
                <span>Revisado {hace(state.seal.checkedAt, ahora)}</span>
              </div>

              {grupo('g-tu', 'Te toca a ti', 'Datos que solo conoce quien entrega. Tu respuesta queda anotada y el agente la lleva al documento.', 'No tienes nada por responder. Si falta algún dato, aparecerá aquí.', humanos, 'human')}
              {grupo('g-agente', 'Le toca al agente', 'Texto que el agente debe completar o corregir en los manuales.', 'El agente no tiene pendientes. Cuando dejes una respuesta o pidas un cambio, lo verás aquí.', agente, 'agent')}

              <section class="grupo" aria-labelledby="g-kit">
                <h2 id="g-kit">Lo resuelve el kit<span class="n-grupo">{kit.length}</span></h2>
                <p>{kit.length ? 'Pasos mecánicos. Se ejecutan aquí y verás la salida en vivo.' : 'No hay pasos mecánicos pendientes. El kit avisa aquí cuando un documento quede desactualizado.'}</p>
                {kit.length > 0 && <ul class="filas">{kit.map((it) => <FilaKit key={it.id} item={it} />)}</ul>}
              </section>

              <section class="grupo" aria-labelledby="g-folios">
                <h2 id="g-folios">Estado de los folios</h2>
                {state.folios.length === 0 ? (
                  <p>El acta todavía no tiene documentos. Crea el primero con <code>handover new</code>.</p>
                ) : (
                  <table class="actas">
                    <thead><tr><th scope="col"><span class="sr">Folio</span></th><th scope="col">Documento</th><th scope="col">Versión</th><th scope="col">Último build</th><th scope="col">Situación</th></tr></thead>
                    <tbody>
                      {state.folios.map((f) => {
                        const s = situacion(f);
                        return (
                          <tr key={f.type}>
                            <td>{f.order}</td>
                            <td>{f.title}</td>
                            <td>{f.version} {ESTADO_DOC[f.status]}</td>
                            <td>{fechaBuild(f.lastBuildAt, ahora)}</td>
                            <td><span class="estado"><span class={`marca ${s.marca}`} role="img" aria-label={TITULO_MARCA[s.marca]} />{s.largo}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </section>
            </>
          )}
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen" ref={sel.margenRef}>
        {!sel.angosto && (
          sel.actual
            ? <div class="nota" style={{ top: `${sel.top}px` }}><Nota key={sel.actual.id} item={sel.actual} /></div>
            : state && <p class="margen-vacio">Elige un pendiente para ver de dónde sale y cómo resolverlo.</p>
        )}
      </aside>
    </>
  );
}
