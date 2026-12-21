import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FindingSeverity, FindingStatus, FindingView, ResultSuiteView } from '../../../src/ui/contract';
import { ApiFailure, getFindings, getResults, patchFinding } from '../api';
import { corto, duracion, fechaDia, plural } from '../format';
import { useMargen } from '../margen';
import { useRecurso } from '../recurso';
import { ErrorLectura, Encabezado } from './comunes';

const GRAVEDAD: Record<FindingSeverity, string> = { blocker: 'Bloqueante', high: 'Alta', medium: 'Media', low: 'Baja' };
const ORDEN_GRAVEDAD: FindingSeverity[] = ['blocker', 'high', 'medium', 'low'];
const ESTADO: Record<FindingStatus, string> = { open: 'abierto', fixed: 'corregido', accepted: 'aceptado', rejected: 'rechazado' };
const ORDEN_ESTADO: FindingStatus[] = ['open', 'fixed', 'accepted', 'rejected'];

export function ordenarHallazgos(lista: FindingView[]): FindingView[] {
  return [...lista].sort(
    (a, b) => ORDEN_GRAVEDAD.indexOf(a.severity) - ORDEN_GRAVEDAD.indexOf(b.severity) || ORDEN_ESTADO.indexOf(a.status) - ORDEN_ESTADO.indexOf(b.status),
  );
}

function Correccion({ f }: { f: FindingView }) {
  if (!f.fixCommit) return null;
  const c = <code>{corto(f.fixCommit)}</code>;
  if (f.fixIncluded === true) return <span class="ok">Corregido en {c}, incluido en la entrega</span>;
  if (f.fixIncluded === false) return <span class="mal">Corregido en {c}, no está en la entrega</span>;
  return <span>Corregido en {c}</span>;
}

function FilaHallazgo({ f, elegido, alElegir }: { f: FindingView; elegido: boolean; alElegir: (id: string) => void }) {
  const id = `h:${f.id}`;
  return (
    <li class={`fila grav-${f.severity}`} role="option" aria-selected={elegido} tabIndex={elegido ? 0 : -1} data-id={id} onClick={() => alElegir(id)} onFocus={() => alElegir(id)}>
      <div>
        <span class="titulo"><span class="id">{f.id}</span> {f.title}</span>
        <span class="donde">
          Gravedad {GRAVEDAD[f.severity].toLowerCase()}, {ESTADO[f.status]}
          {f.fixCommit && <>. <Correccion f={f} /></>}
        </span>
      </div>
    </li>
  );
}

/** Procedencia del resultado: quién lo produjo y si corresponde a la entrega. */
export function Procedencia({ s }: { s: ResultSuiteView }) {
  const clase = s.runner === 'handover test' ? 'kit' : 'mano';
  const texto = s.runner === 'handover test' ? 'Ejecutada por el kit' : s.runner === 'import' ? 'Importada a mano' : 'Sin procedencia';
  const aviso = s.matchesDelivery === false ? 'de otro commit que la entrega' : s.dirty ? 'con el árbol sin confirmar' : null;
  return (
    <span class="procedencia">
      <span class={`sellito ${clase}${aviso ? ' aviso' : ''}`}>{texto}</span>
      {aviso && <span class="aviso-texto">{aviso}</span>}
    </span>
  );
}

function Barra({ s }: { s: ResultSuiteView }) {
  const total = Math.max(s.total, 1);
  const malas = s.failed + s.errors;
  return (
    <span class="barra" aria-hidden="true">
      <span class="barra-ok" style={{ width: `${(s.passed / total) * 100}%` }} />
      <span class="barra-mal" style={{ width: `${(malas / total) * 100}%` }} />
    </span>
  );
}

function recuento(s: ResultSuiteView): string {
  const base = `${s.passed} de ${s.total} pasaron`;
  const extra = [s.failed ? plural(s.failed, 'falló', 'fallaron') : '', s.errors ? plural(s.errors, 'error', 'errores') : '', s.skipped ? plural(s.skipped, 'omitida', 'omitidas') : ''].filter(Boolean);
  return extra.length ? `${base}, ${extra.join(', ')}` : base;
}

function FilaSuite({ s, elegido, alElegir }: { s: ResultSuiteView; elegido: boolean; alElegir: (id: string) => void }) {
  const id = `s:${s.name}`;
  const mala = s.failed + s.errors > 0;
  return (
    <li class={`fila suite ${mala ? 'con-fallas' : ''}`} role="option" aria-selected={elegido} tabIndex={elegido ? 0 : -1} data-id={id} onClick={() => alElegir(id)} onFocus={() => alElegir(id)}>
      <div>
        <span class="titulo">{s.name}</span>
        <span class="donde"><span class={mala ? 'mal' : ''}>{recuento(s)}</span></span>
        <Barra s={s} />
      </div>
      <Procedencia s={s} />
    </li>
  );
}

const ETIQUETA_ESTADO: Array<[FindingStatus, string]> = [['open', 'Abierto'], ['fixed', 'Corregido'], ['accepted', 'Aceptado'], ['rejected', 'Rechazado']];

interface Valores {
  status: FindingStatus;
  fixCommit: string;
  note: string;
}

const valoresDe = (f: FindingView): Valores => ({ status: f.status, fixCommit: f.fixCommit ?? '', note: f.note ?? '' });
const iguales = (a: Valores, b: Valores): boolean => a.status === b.status && a.fixCommit === b.fixCommit && a.note === b.note;

/** El editor corto de un hallazgo. Si el archivo cambia mientras se edita, lo escrito se conserva y se avisa. */
function Editor({ f, etag, alGuardar, alRecargar }: { f: FindingView; etag: string | null; alGuardar: () => void; alRecargar: () => void }) {
  const [valores, setValores] = useState<Valores>(valoresDe(f));
  const base = useRef<{ valores: Valores; etag: string | null }>({ valores: valoresDe(f), etag });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error' | 'conflicto'; texto: string } | null>(null);

  // Si el hallazgo cambia afuera y no hay nada escrito, se toma la versión nueva; si hay texto escrito, se conserva.
  useEffect(() => {
    const nuevo = valoresDe(f);
    setValores((actual) => {
      if (iguales(actual, base.current.valores)) {
        base.current = { valores: nuevo, etag };
        return nuevo;
      }
      return actual;
    });
  }, [f, etag]);

  const cambiado = !iguales(valores, base.current.valores);
  const poner = (parte: Partial<Valores>): void => {
    setValores((v) => ({ ...v, ...parte }));
    setAviso(null);
  };

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    setGuardando(true);
    setAviso(null);
    const antes = base.current.valores;
    const cambios = {
      ...(valores.status !== antes.status ? { status: valores.status } : {}),
      ...(valores.fixCommit.trim() !== antes.fixCommit ? { fixCommit: valores.fixCommit.trim() || null } : {}),
      ...(valores.note !== antes.note ? { note: valores.note.trim() || null } : {}),
    };
    try {
      const r = await patchFinding(f.id, base.current.etag, cambios);
      base.current = { valores: valoresDe(r.cuerpo), etag: r.etag };
      setValores(valoresDe(r.cuerpo));
      setAviso({ tipo: 'ok', texto: 'Cambios guardados en findings.yaml.' });
      alGuardar();
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 409) {
        setAviso({ tipo: 'conflicto', texto: 'findings.yaml cambió mientras editabas. Lo que escribiste sigue aquí y no se guardó.' });
      } else {
        setAviso({ tipo: 'error', texto: e instanceof ApiFailure ? e.message : 'No se guardaron los cambios. Vuelve a intentarlo.' });
      }
    } finally {
      setGuardando(false);
    }
  };

  const recargar = (): void => {
    base.current = { valores: valoresDe(f), etag };
    setValores(valoresDe(f));
    setAviso(null);
    alRecargar();
  };

  const id = `ed-${f.id}`;
  return (
    <form class="editor" onSubmit={guardar}>
      <label for={`${id}-estado`}>Estado</label>
      <select id={`${id}-estado`} value={valores.status} onChange={(e) => poner({ status: (e.target as HTMLSelectElement).value as FindingStatus })}>
        {ETIQUETA_ESTADO.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <label for={`${id}-commit`}>Commit de la corrección</label>
      <input id={`${id}-commit`} class="mono" value={valores.fixCommit} placeholder="Por ejemplo 4f2a1c9" autocomplete="off" spellcheck={false} onInput={(e) => poner({ fixCommit: (e.target as HTMLInputElement).value })} />
      <label for={`${id}-nota`}>Nota</label>
      <textarea id={`${id}-nota`} rows={3} value={valores.note} onInput={(e) => poner({ note: (e.target as HTMLTextAreaElement).value })} />
      <button class="boton" type="submit" disabled={guardando || !cambiado}>{guardando ? 'Guardando' : 'Guardar cambios'}</button>
      {aviso && (
        <div class={`ayuda aviso-${aviso.tipo === 'ok' ? 'ok' : 'error'}`} role={aviso.tipo === 'ok' ? 'status' : 'alert'}>
          <p>{aviso.texto}</p>
          {aviso.tipo === 'conflicto' && <button class="enlace" type="button" onClick={recargar}>Cargar la versión actual y descartar mis cambios</button>}
        </div>
      )}
    </form>
  );
}

function NotaHallazgo({ f, etag, alGuardar, alRecargar }: { f: FindingView; etag: string | null; alGuardar: () => void; alRecargar: () => void }) {
  return (
    <div class="nota-int">
      <p class="ref"><code>findings.yaml{f.line ? `:${f.line}` : ''}</code></p>
      {f.area && <p class="texto-margen apagado">Área: {f.area}</p>}
      {f.description ? <p class="texto-margen">{f.description}</p> : <p class="texto-margen apagado">Este hallazgo no tiene descripción en findings.yaml.</p>}
      {f.note && <p class="texto-margen"><strong>Nota.</strong> {f.note}</p>}
      <p class="ayuda verif">{f.verified ? `Verificado el ${fechaDia(f.verified.date)}, ${f.verified.method}.` : 'Sin verificación registrada.'}</p>
      <Editor key={f.id} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} />
    </div>
  );
}

function NotaSuite({ s }: { s: ResultSuiteView }) {
  return (
    <div class="nota-int">
      <p class="ref">
        {s.commit ? <>Commit <code>{corto(s.commit)}</code></> : 'Sin commit registrado'}
        {s.recordedAt ? `, ${fechaDia(s.recordedAt)}` : ''}
        {s.durationMs !== null ? `, ${duracion(s.durationMs)}` : ''}
      </p>
      {s.matchesDelivery === false && <p class="ayuda aviso-ocre">Esta ejecución es de otro código que el de la entrega. Vuelve a correr las pruebas sobre el commit entregado.</p>}
      {s.dirty && <p class="ayuda aviso-ocre">El árbol de trabajo tenía cambios sin confirmar cuando se corrió.</p>}
      {s.command ? <pre class="comando"><code>{s.command}</code></pre> : <p class="ayuda">No se registró el comando. Se importó el reporte sin él.</p>}
      {s.failures.length > 0 ? (
        <>
          <p class="texto-margen"><strong>{s.failures.length === 1 ? 'Primera falla' : `Primeras ${s.failures.length} fallas`}</strong></p>
          <ul class="fallas">
            {s.failures.slice(0, 5).map((fa, i) => (
              <li key={i}>
                <span class="falla-nombre">{fa.suite ? `${fa.suite}: ` : ''}{fa.name}</span>
                <pre class="falla-msg"><code>{fa.message}</code></pre>
              </li>
            ))}
          </ul>
          {s.failures.length > 5 && <p class="ayuda">Hay {s.failures.length - 5} fallas más en el reporte.</p>}
        </>
      ) : (
        <p class="ayuda">{s.failed + s.errors > 0 ? 'El reporte no trae el detalle de las fallas.' : 'No hay fallas registradas.'}</p>
      )}
    </div>
  );
}

export function Hallazgos() {
  const hallazgos = useRecurso(getFindings, ['findings']);
  const resultados = useRecurso(getResults, ['results']);
  const lista = ordenarHallazgos(hallazgos.datos?.findings ?? []);
  const suites = resultados.datos?.suites ?? [];
  const claves = [...lista.map((f) => `h:${f.id}`), ...suites.map((s) => `s:${s.name}`)];
  const sel = useMargen(claves);
  const etag = hallazgos.datos?.etag ?? null;
  const cargando = (hallazgos.cargando && !hallazgos.datos) || (resultados.cargando && !resultados.datos);
  const abiertos = lista.filter((f) => f.status === 'open').length;

  const hallazgoActual = lista.find((f) => `h:${f.id}` === sel.elegido) ?? null;
  const suiteActual = suites.find((s) => `s:${s.name}` === sel.elegido) ?? null;
  const nota = hallazgoActual
    ? <NotaHallazgo f={hallazgoActual} etag={etag} alGuardar={hallazgos.recargar} alRecargar={hallazgos.recargar} />
    : suiteActual ? <NotaSuite s={suiteActual} /> : null;

  const reintentar = (): void => {
    hallazgos.recargar();
    resultados.recargar();
  };

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int">
          <ErrorLectura error={hallazgos.error ?? resultados.error} alReintentar={reintentar} />
          <Encabezado titulo="Hallazgos y pruebas">
            <p class="anclaje" aria-live="polite">
              {cargando ? 'Leyendo el expediente…' : `${plural(abiertos, 'hallazgo abierto', 'hallazgos abiertos')} de ${lista.length}, ${plural(suites.length, 'suite de pruebas', 'suites de pruebas')}`}
            </p>
          </Encabezado>

          <section class="grupo" aria-labelledby="g-hallazgos">
            <h2 id="g-hallazgos">Hallazgos<span class="n-grupo">{lista.length}</span></h2>
            {lista.length === 0 && !cargando ? (
              <p>No hay hallazgos registrados. Cuando el equipo o el agente encuentren uno, anótalo en <code>findings.yaml</code> y aparecerá aquí.</p>
            ) : (
              <>
                <p>De más grave a menos grave, con los abiertos primero. La franja de la izquierda marca la gravedad.</p>
                <ul class="filas" role="listbox" aria-label="Hallazgos" onKeyDown={sel.teclas}>
                  {lista.map((f) => (
                    <Fragment key={f.id}>
                      <FilaHallazgo f={f} elegido={sel.elegido === `h:${f.id}`} alElegir={sel.elegir} />
                      {sel.angosto && sel.elegido === `h:${f.id}` && <li role="none" class="nota-en-fila"><NotaHallazgo f={f} etag={etag} alGuardar={hallazgos.recargar} alRecargar={hallazgos.recargar} /></li>}
                    </Fragment>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section class="grupo" aria-labelledby="g-pruebas">
            <h2 id="g-pruebas">Pruebas<span class="n-grupo">{suites.length}</span></h2>
            {suites.length === 0 && !cargando ? (
              <p>Todavía no hay resultados de pruebas. Corre <code>handover test</code> o importa un reporte con <code>handover results import</code>.</p>
            ) : (
              <>
                <p>Cada suite dice quién la ejecutó y si corresponde al código entregado.</p>
                <ul class="filas" role="listbox" aria-label="Suites de pruebas" onKeyDown={sel.teclas}>
                  {suites.map((s) => (
                    <Fragment key={s.name}>
                      <FilaSuite s={s} elegido={sel.elegido === `s:${s.name}`} alElegir={sel.elegir} />
                      {sel.angosto && sel.elegido === `s:${s.name}` && <li role="none" class="nota-en-fila"><NotaSuite s={s} /></li>}
                    </Fragment>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen" ref={sel.margenRef}>
        {!sel.angosto && (nota ? <div class="nota" style={{ top: `${sel.top}px` }}>{nota}</div> : !cargando && <p class="margen-vacio">Elige un hallazgo o una suite para ver su detalle.</p>)}
      </aside>
    </>
  );
}
