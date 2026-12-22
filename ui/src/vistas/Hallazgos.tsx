import { Fragment } from 'preact';
import { useEffect } from 'preact/hooks';
import type { FindingSeverity, FindingStatus, FindingView, ResultSuiteView } from '../../../src/ui/contract';
import { getFindings, getResults } from '../api';
import { useDatos } from '../datos';
import { corto, duracion, fechaDia, plural } from '../format';
import { FichaHallazgo, GRAVEDAD } from '../hallazgo';
import { useLista } from '../lista';
import { Panel } from '../panel';
import { useRecurso } from '../recurso';
import { useRuta } from '../router';
import { conMarcas, Encabezado, ErrorLectura } from './comunes';

const ORDEN_GRAVEDAD: FindingSeverity[] = ['blocker', 'high', 'medium', 'low'];
const ESTADO: Record<FindingStatus, string> = { open: 'Abierto', fixed: 'Corregido', accepted: 'Aceptado', rejected: 'Rechazado' };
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

type AtributosFila = ReturnType<ReturnType<typeof useLista>['fila']>;

function FilaHallazgo({ f, attrs }: { f: FindingView; attrs: AtributosFila }) {
  return (
    <li class={`fila ${f.status === 'open' ? '' : 'contestada'}`} {...attrs}>
      <span class={`gravedad g-${f.severity}`}>{GRAVEDAD[f.severity]}</span>
      <div>
        <span class="titulo"><span class="id">{f.id}</span> {conMarcas(f.title)}</span>
        <span class="donde">
          {ESTADO[f.status]}{f.area ? <>, {conMarcas(f.area)}</> : ''}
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

function FilaSuite({ s, attrs }: { s: ResultSuiteView; attrs: AtributosFila }) {
  const mala = s.failed + s.errors > 0;
  return (
    <li class={`fila suite ${mala ? 'con-fallas' : ''}`} {...attrs}>
      <div>
        <span class="titulo">{s.name}</span>
        <span class="donde"><span class={mala ? 'mal' : ''}>{recuento(s)}</span></span>
        <Barra s={s} />
      </div>
      <Procedencia s={s} />
    </li>
  );
}

function NotaHallazgo({ f, etag, alGuardar, alRecargar }: { f: FindingView; etag: string | null; alGuardar: () => void; alRecargar: () => void }) {
  return (
    <div class="detalle">
      <FichaHallazgo key={f.id} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} />
    </div>
  );
}

function NotaSuite({ s }: { s: ResultSuiteView }) {
  return (
    <div class="detalle">
      <h2>{s.name}</h2>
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
  const datos = useDatos();
  const guardado = (): void => {
    hallazgos.recargar();
    datos.recargar();
  };
  const lista = ordenarHallazgos(hallazgos.datos?.findings ?? []);
  const suites = resultados.datos?.suites ?? [];
  const claves = [...lista.map((f) => `h:${f.id}`), ...suites.map((s) => `s:${s.name}`)];
  const { params } = useRuta();
  const sel = useLista(claves);
  const pedido = params.get('id');
  useEffect(() => {
    if (pedido) sel.irA(`h:${pedido}`);
  }, [pedido, claves.length]);
  const etag = hallazgos.datos?.etag ?? null;
  const cargando = (hallazgos.cargando && !hallazgos.datos) || (resultados.cargando && !resultados.datos);
  const abiertos = lista.filter((f) => f.status === 'open').length;

  const hallazgoActual = lista.find((f) => `h:${f.id}` === sel.elegido) ?? null;
  const suiteActual = suites.find((s) => `s:${s.name}` === sel.elegido) ?? null;
  const nota = hallazgoActual
    ? <NotaHallazgo f={hallazgoActual} etag={etag} alGuardar={guardado} alRecargar={guardado} />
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
            <p class="explica" aria-live="polite">
              {cargando ? 'Leyendo la entrega…' : `${plural(abiertos, 'hallazgo abierto', 'hallazgos abiertos')} de ${lista.length}, ${plural(suites.length, 'suite de pruebas', 'suites de pruebas')}`}
            </p>
          </Encabezado>

          <section class="grupo" aria-labelledby="g-hallazgos">
            <h2 id="g-hallazgos">Hallazgos<span class="cuenta">{lista.length}</span></h2>
            {lista.length === 0 && !cargando ? (
              <p>No hay hallazgos registrados. Cuando el equipo o el agente encuentren uno, anótalo en <code>findings.yaml</code> y aparecerá aquí.</p>
            ) : (
              <>
                <ul class="filas" role="listbox" aria-label="Hallazgos" onKeyDown={sel.teclas}>
                  {lista.map((f) => (
                    <Fragment key={f.id}>
                      <FilaHallazgo f={f} attrs={sel.fila(`h:${f.id}`)} />
                      {sel.angosto && sel.elegido === `h:${f.id}` && <li role="none" class="detalle-en-fila"><NotaHallazgo f={f} etag={etag} alGuardar={guardado} alRecargar={guardado} /></li>}
                    </Fragment>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section class="grupo" aria-labelledby="g-pruebas">
            <h2 id="g-pruebas">Pruebas<span class="cuenta">{suites.length}</span></h2>
            {suites.length === 0 && !cargando ? (
              <p>Todavía no hay resultados de pruebas. Corre <code>handover test</code> o importa un reporte con <code>handover results import</code>.</p>
            ) : (
              <>
                <ul class="filas" role="listbox" aria-label="Suites de pruebas" onKeyDown={sel.teclas}>
                  {suites.map((s) => (
                    <Fragment key={s.name}>
                      <FilaSuite s={s} attrs={sel.fila(`s:${s.name}`)} />
                      {sel.angosto && sel.elegido === `s:${s.name}` && <li role="none" class="detalle-en-fila"><NotaSuite s={s} /></li>}
                    </Fragment>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      </main>
      {!sel.angosto && nota && <Panel id="hallazgos" etiqueta="Detalle" inicial={420}>{nota}</Panel>}
    </>
  );
}
