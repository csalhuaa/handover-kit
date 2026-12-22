import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AcceptanceCase, AcceptanceObservation, AcceptanceResponse, AcceptanceTotals, CaseResult, CaseUpdate, FinalCheckIssue, TraceabilityFeatureView, TraceabilityResponse } from '../../../src/ui/contract';
import { conCambio, criterio } from '../aceptacion';
import { ApiFailure, getAcceptance, getTraceability, patchCase, patchObservation, postObservation } from '../api';
import { fechaDia, hoy, plural } from '../format';
import { useMargen } from '../margen';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Encabezado, ErrorLectura } from './comunes';

const OPCIONES: Array<[Exclude<CaseResult, 'pending'>, string]> = [['pass', 'Conforme'], ['fail', 'No conforme'], ['na', 'No aplica']];
const TEXTO_RESULTADO: Record<CaseResult, string> = { pending: 'Pendiente', pass: 'Conforme', fail: 'No conforme', na: 'No aplica' };
const CRITICIDAD: Record<AcceptanceObservation['severity'], string> = { critical: 'Crítica', medium: 'Media', low: 'Baja' };
const CLAVE_PROBADOR = 'handover.probador';

const probadorGuardado = (): string => {
  try {
    return localStorage.getItem(CLAVE_PROBADOR) ?? '';
  } catch {
    return '';
  }
};
const recordarProbador = (nombre: string): void => {
  try {
    if (nombre) localStorage.setItem(CLAVE_PROBADOR, nombre);
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
};

function Resumen({ t }: { t: AcceptanceTotals }) {
  const ejecutados = t.total - t.pending;
  const base = Math.max(t.total, 1);
  return (
    <div class="anclaje resumen-casos">
      <span aria-live="polite">{`${ejecutados} de ${t.total} ejecutados, ${t.criticalPass} de ${t.critical} críticos conformes`}</span>
      <span class="barra" role="img" aria-label={`${t.pass} conformes, ${t.fail} no conformes, ${t.na} no aplican, ${t.pending} pendientes`}>
        <span class="barra-ok" style={{ width: `${(t.pass / base) * 100}%` }} />
        <span class="barra-mal" style={{ width: `${(t.fail / base) * 100}%` }} />
        <span class="barra-na" style={{ width: `${(t.na / base) * 100}%` }} />
      </span>
    </div>
  );
}

function Segmentado({ c, alMarcar }: { c: AcceptanceCase; alMarcar: (c: AcceptanceCase, r: CaseResult) => void }) {
  return (
    <div class="segmentado" role="group" aria-label={`Resultado de ${c.id}`}>
      {OPCIONES.map(([v, texto]) => (
        <button key={v} type="button" class={`seg seg-${v}`} aria-pressed={c.result === v} onClick={() => alMarcar(c, c.result === v ? 'pending' : v)}>
          {texto}
        </button>
      ))}
    </div>
  );
}

function FilaCaso({ c, elegido, alElegir, alMarcar }: { c: AcceptanceCase; elegido: boolean; alElegir: (id: string) => void; alMarcar: (c: AcceptanceCase, r: CaseResult) => void }) {
  const detalle = [
    c.result === 'pending' ? null : TEXTO_RESULTADO[c.result],
    c.tester,
    c.date ? fechaDia(c.date) : null,
    c.observations.length ? plural(c.observations.length, 'observación', 'observaciones') : null,
  ].filter(Boolean);
  return (
    <li class={`fila caso est-${c.result}`}>
      <div class="caso-cuerpo" role="option" aria-selected={elegido} tabIndex={elegido ? 0 : -1} data-id={c.id} onClick={() => alElegir(c.id)} onFocus={() => alElegir(c.id)}>
        <span class="titulo">
          <span class="id">{c.id}</span> {c.objective}
          {c.critical && <span class="critico">Crítico</span>}
        </span>
        {detalle.length > 0 && <span class="donde">{detalle.join(', ')}</span>}
      </div>
      <Segmentado c={c} alMarcar={alMarcar} />
    </li>
  );
}

function pasosDe(texto: string): string[] {
  const partes = texto.split(/\s+(?=\d+\.\s)/).map((p) => p.trim()).filter(Boolean);
  return partes.length > 1 ? partes : [];
}

interface Acciones {
  guardarCaso: (id: string, cambios: CaseUpdate, parte: Partial<AcceptanceCase>) => Promise<boolean>;
  crearObservacion: (caseId: string, descripcion: string, severidad: AcceptanceObservation['severity'], accion: string) => Promise<boolean>;
  cambiarObservacion: (id: string, cambios: { status?: 'open' | 'resolved'; promote?: boolean }) => Promise<boolean>;
}

function FormObservacion({ c, acciones, alCerrar }: { c: AcceptanceCase; acciones: Acciones; alCerrar: () => void }) {
  const [descripcion, setDescripcion] = useState('');
  const [severidad, setSeveridad] = useState<AcceptanceObservation['severity']>(c.critical ? 'critical' : 'medium');
  const [accion, setAccion] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const enviar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    setEnviando(true);
    if (await acciones.crearObservacion(c.id, descripcion.trim(), severidad, accion.trim())) alCerrar();
    setEnviando(false);
  };
  return (
    <form class="editor form-obs" onSubmit={enviar} aria-label={`Observación de ${c.id}`}>
      <p class="texto-margen"><strong>{c.id} quedó no conforme.</strong> Anota qué ocurrió para que el proveedor lo corrija.</p>
      <label for={`obs-d-${c.id}`}>Qué ocurrió</label>
      <textarea id={`obs-d-${c.id}`} ref={ref} rows={4} required value={descripcion} onInput={(e) => setDescripcion((e.target as HTMLTextAreaElement).value)} />
      <label for={`obs-s-${c.id}`}>Criticidad</label>
      <select id={`obs-s-${c.id}`} value={severidad} onChange={(e) => setSeveridad((e.target as HTMLSelectElement).value as AcceptanceObservation['severity'])}>
        {(Object.keys(CRITICIDAD) as Array<AcceptanceObservation['severity']>).map((k) => <option key={k} value={k}>{CRITICIDAD[k]}</option>)}
      </select>
      <label for={`obs-a-${c.id}`}>Acción acordada y plazo (opcional)</label>
      <input id={`obs-a-${c.id}`} value={accion} onInput={(e) => setAccion((e.target as HTMLInputElement).value)} />
      <button class="boton" type="submit" disabled={enviando || !descripcion.trim()}>{enviando ? 'Guardando' : 'Registrar observación'}</button>{' '}
      <button class="enlace" type="button" onClick={alCerrar}>Ahora no</button>
    </form>
  );
}

function Observacion({ o, acciones }: { o: AcceptanceObservation; acciones: Acciones }) {
  const [ocupada, setOcupada] = useState(false);
  const hacer = async (cambios: { status?: 'open' | 'resolved'; promote?: boolean }): Promise<void> => {
    setOcupada(true);
    await acciones.cambiarObservacion(o.id, cambios);
    setOcupada(false);
  };
  return (
    <li class={`obs sev-${o.severity}`}>
      <p class="texto-margen"><span class="id">{o.id}</span> <strong>{CRITICIDAD[o.severity]}</strong>, {o.status === 'open' ? 'abierta' : 'resuelta'}</p>
      <p class="texto-margen">{o.description}</p>
      {o.action && <p class="texto-margen apagado">Acción acordada: {o.action}</p>}
      <p class="obs-acciones">
        <button class="enlace" type="button" disabled={ocupada} onClick={() => void hacer({ status: o.status === 'open' ? 'resolved' : 'open' })}>
          {o.status === 'open' ? 'Marcar como resuelta' : 'Reabrir'}
        </button>
        {o.finding ? <span class="ok">Registrada como hallazgo {o.finding}</span> : <button class="enlace" type="button" disabled={ocupada} onClick={() => void hacer({ promote: true })}>Registrar como hallazgo</button>}
      </p>
    </li>
  );
}

function NotaCaso({ c, observaciones, acciones, formAbierto, alCerrarForm }: { c: AcceptanceCase; observaciones: AcceptanceObservation[]; acciones: Acciones; formAbierto: boolean; alCerrarForm: () => void }) {
  const [actual, setActual] = useState(c.actual ?? '');
  const [probador, setProbador] = useState(c.tester ?? probadorGuardado());
  const [fecha, setFecha] = useState(c.date ?? hoy());
  const [evidencia, setEvidencia] = useState(c.evidence ?? '');
  const [guardando, setGuardando] = useState(false);
  const base = useRef({ actual: c.actual ?? '', tester: c.tester ?? '', date: c.date ?? '', evidence: c.evidence ?? '' });
  const cambios: CaseUpdate = {
    ...(actual !== base.current.actual ? { actual: actual.trim() || null } : {}),
    ...(probador !== base.current.tester ? { tester: probador.trim() || null } : {}),
    ...(fecha !== base.current.date ? { date: fecha || null } : {}),
    ...(evidencia !== base.current.evidence ? { evidence: evidencia.trim() || null } : {}),
  };
  const hayCambios = Object.keys(cambios).length > 0;
  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    setGuardando(true);
    recordarProbador(probador.trim());
    const ok = await acciones.guardarCaso(c.id, cambios, { actual: actual.trim() || null, tester: probador.trim() || null, date: fecha || null, evidence: evidencia.trim() || null });
    if (ok) base.current = { actual, tester: probador, date: fecha, evidence: evidencia };
    setGuardando(false);
  };
  const pasos = c.steps ? pasosDe(c.steps) : [];
  const id = `caso-${c.id}`;
  return (
    <div class="nota-int">
      <p class="ref">pruebas-aceptacion, {c.group}</p>
      <p class="texto-margen"><strong>{c.id}</strong> {c.objective}</p>
      {c.steps && (
        <>
          <p class="texto-margen"><strong>Pasos</strong></p>
          {pasos.length ? <ol class="pasos">{pasos.map((p, i) => <li key={i}>{p.replace(/^\d+\.\s*/, '')}</li>)}</ol> : <p class="texto-margen">{c.steps}</p>}
        </>
      )}
      {c.expected && <p class="texto-margen"><strong>Resultado esperado.</strong> {c.expected}</p>}
      {!c.steps && !c.expected && <p class="texto-margen apagado">El documento no trae pasos ni resultado esperado para este caso.</p>}

      {formAbierto && c.result === 'fail' && <FormObservacion key={c.id} c={c} acciones={acciones} alCerrar={alCerrarForm} />}

      <form class="editor" onSubmit={guardar} aria-label={`Registro de ${c.id}`}>
        <label for={`${id}-real`}>Resultado real obtenido</label>
        <textarea id={`${id}-real`} rows={3} value={actual} onInput={(e) => setActual((e.target as HTMLTextAreaElement).value)} />
        <label for={`${id}-prob`}>Probador</label>
        <input id={`${id}-prob`} value={probador} autocomplete="name" onInput={(e) => setProbador((e.target as HTMLInputElement).value)} />
        <label for={`${id}-fecha`}>Fecha</label>
        <input id={`${id}-fecha`} type="date" value={fecha} onInput={(e) => setFecha((e.target as HTMLInputElement).value)} />
        <label for={`${id}-evi`}>Evidencia</label>
        <input id={`${id}-evi`} value={evidencia} placeholder="Nombre de la captura o del archivo" onInput={(e) => setEvidencia((e.target as HTMLInputElement).value)} />
        <button class="boton" type="submit" disabled={guardando || !hayCambios}>{guardando ? 'Guardando' : 'Guardar datos del caso'}</button>
      </form>

      {observaciones.length > 0 && (
        <>
          <p class="texto-margen sub-margen"><strong>{plural(observaciones.length, 'observación', 'observaciones')}</strong></p>
          <ul class="obs-lista">{observaciones.map((o) => <Observacion key={o.id} o={o} acciones={acciones} />)}</ul>
        </>
      )}
      {c.result === 'fail' && !formAbierto && observaciones.length === 0 && <p class="ayuda">Este caso es no conforme y no tiene observación. Descríbela para que el proveedor pueda corregirlo.</p>}
    </div>
  );
}

const MAX_FALTAS = 10;

/** Same rule in the same document (e.g. one error per [por confirmar]) is shown once, with its count. */
function agrupar(lista: FinalCheckIssue[]): Array<FinalCheckIssue & { veces: number }> {
  const grupos = new Map<string, FinalCheckIssue & { veces: number }>();
  for (const f of lista) {
    const clave = `${f.document ?? ''}\u0000${f.rule}`;
    const g = grupos.get(clave);
    if (g) g.veces++;
    else grupos.set(clave, { ...f, veces: 1 });
  }
  return [...grupos.values()];
}

function Faltas({ lista }: { lista: FinalCheckIssue[] }) {
  const grupos = agrupar(lista);
  const resto = grupos.length - MAX_FALTAS;
  return (
    <>
    <ul class="filas faltas">
      {grupos.slice(0, MAX_FALTAS).map((f, i) => (
        <li key={`${f.rule}-${i}`} class="fila grav-high">
          <div>
            <span class="titulo">{f.message}{f.veces > 1 ? ` (${f.veces} veces en este documento)` : ''}</span>
            <span class="donde">{f.document ? `${f.document}, ` : ''}<code>{f.rule}</code>{f.hint ? <>. Arreglo: <code>{f.hint}</code></> : null}</span>
          </div>
        </li>
      ))}
    </ul>
    {resto > 0 && <p class="mas">Y {resto} tipos más. Corre <code>handover check --final</code> para verlas todas.</p>}
    </>
  );
}

function Trazabilidad({ data, alElegirCaso }: { data: TraceabilityResponse; alElegirCaso: (id: string) => void }) {
  const renderManual = (m: TraceabilityFeatureView['manual'][number], i: number) =>
    m.missing || !m.heading
      ? <span key={`m-${i}`} class="traza-faltante">[por confirmar]</span>
      : <a key={`m-${i}`} class="traza-manual" href="#/expediente?doc=manual-usuario">{m.heading}</a>;
  return (
    <section class="grupo" id="trazabilidad" aria-labelledby="g-trazabilidad">
      <h2 id="g-trazabilidad">Trazabilidad<span class="n-grupo">{data.features.length}</span></h2>
      <ul class="filas">
        {data.features.map((f) => (
          <li key={f.id} class={`fila traza cov-${f.coverage}`}>
            <div>
              <span class="titulo">
                <span class="id">{f.id}</span> {f.feature}
                {f.role && <span class="traza-rol"> ({f.role})</span>}
              </span>
              <div class="traza-meta">
                {f.cases.length > 0 ? (
                  <span class="traza-casos">
                    {f.cases.map((c) => (
                      <button key={c.id} type="button" class={`traza-caso est-${c.result}`} onClick={() => alElegirCaso(c.id)}>
                        {c.id}
                      </button>
                    ))}
                  </span>
                ) : (
                  <span>Sin casos</span>
                )}
                {f.manual.length > 0 && f.manual.map(renderManual)}
                {f.findings.length > 0 && <span>Hallazgos: {f.findings.join(', ')}</span>}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {data.inconsistencies.length > 0 && (
        <ul class="filas traza-inconsistencias" aria-label="Inconsistencias de trazabilidad">
          {data.inconsistencies.map((inc, i) => (
            <li key={`${inc.kind}-${i}`} class={`fila traza-inc inc-${inc.kind}`}>
              <div>
                <span class="titulo">{inc.message}</span>
                {inc.fix && <span class="donde">{inc.fix}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Acta() {
  const { params } = useRuta();
  const rec = useRecurso(getAcceptance, ['acceptance']);
  const trazaRec = useRecurso(getTraceability, ['acceptance']);
  const [resp, setResp] = useState<AcceptanceResponse | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [formObs, setFormObs] = useState<string | null>(null);
  const [casoScroll, setCasoScroll] = useState<string | null>(null);
  // Un caso recién marcado sigue en la lista de pendientes hasta cambiar de filtro: ahí se anota la observación.
  const [tocados, setTocados] = useState<string[]>([]);
  const respRef = useRef<AcceptanceResponse | null>(null);
  const etag = useRef<string | null>(null);
  const pendientes = useRef(0);
  const cola = useRef<Promise<unknown>>(Promise.resolve());
  respRef.current = resp;

  // La lectura del servidor reemplaza lo local, salvo mientras hay guardados en vuelo.
  useEffect(() => {
    if (rec.datos && pendientes.current === 0) {
      setResp(rec.datos);
      etag.current = rec.datos.etag;
    }
  }, [rec.datos]);

  const fallo = (e: unknown): void => {
    if (e instanceof ApiFailure && e.status === 409) {
      setAviso('acceptance.yaml cambió mientras trabajabas. Volví a leerlo: revisa que tu marca siga como la dejaste.');
      rec.recargar();
    } else {
      setAviso(e instanceof ApiFailure ? e.message : 'No se pudo guardar. Vuelve a intentarlo.');
    }
  };

  /** Guardados en cola, de a uno, con el etag más reciente. Devuelve si salió bien. */
  const encolar = (optimista: ((r: AcceptanceResponse) => AcceptanceResponse) | null, enviar: (etag: string | null) => Promise<{ cuerpo: AcceptanceResponse; etag: string | null }>): Promise<boolean> => {
    const antes = respRef.current;
    if (optimista) setResp((r) => (r ? optimista(r) : r));
    setAviso(null);
    pendientes.current += 1;
    const tarea = cola.current.then(async () => {
      try {
        const r = await enviar(etag.current);
        etag.current = r.etag ?? r.cuerpo.etag;
        // Con otro guardado en cola, la respuesta no trae todavía su marca: se espera a la última.
        if (pendientes.current === 1) {
          setResp(r.cuerpo);
          trazaRec.recargar();
        }
        return true;
      } catch (e) {
        if (optimista) setResp(antes); // deshace la marca que no se guardó
        fallo(e);
        return false;
      } finally {
        pendientes.current -= 1;
      }
    });
    cola.current = tarea;
    return tarea;
  };

  const acciones: Acciones = {
    guardarCaso: (id, cambios, parte) => encolar((r) => conCambio(r, id, parte), (e) => patchCase(id, e, cambios)),
    crearObservacion: (caseId, descripcion, severity, accion) => encolar(null, (e) => postObservation(e, { caseId, description: descripcion, severity, ...(accion ? { action: accion } : {}) })),
    cambiarObservacion: (id, cambios) => encolar(null, (e) => patchObservation(id, e, cambios)),
  };

  const marcar = (c: AcceptanceCase, nuevo: CaseResult): void => {
    const cambios: CaseUpdate = { result: nuevo };
    const parte: Partial<AcceptanceCase> = { result: nuevo };
    if (nuevo !== 'pending') {
      if (!c.date) parte.date = cambios.date = hoy();
      const probador = probadorGuardado();
      if (!c.tester && probador) parte.tester = cambios.tester = probador;
    }
    sel.elegir(c.id);
    setTocados((t) => (t.includes(c.id) ? t : [...t, c.id]));
    setFormObs(nuevo === 'fail' ? c.id : null);
    void acciones.guardarCaso(c.id, cambios, parte);
  };

  const todos = params.get('ver') === 'todos';
  const casos = resp?.cases ?? [];
  const visibles = todos ? casos : casos.filter((c) => c.result === 'pending' || tocados.includes(c.id));
  const sel = useMargen(visibles.map((c) => c.id));
  const actual = visibles.find((c) => c.id === sel.elegido) ?? null;
  const irACaso = (caseId: string): void => {
    if (!visibles.some((c) => c.id === caseId)) {
      setTocados((t) => (t.includes(caseId) ? t : [...t, caseId]));
    }
    sel.elegir(caseId);
    setCasoScroll(caseId);
  };
  useEffect(() => {
    if (!casoScroll) return;
    const el = sel.hojaRef.current?.querySelector<HTMLElement>(`[role="option"][data-id="${CSS.escape(casoScroll)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
      setCasoScroll(null);
    }
  }, [casoScroll, visibles.length]);
  const cargando = rec.cargando && !resp;
  const filtrar = (ver: string): void => {
    setTocados([]);
    irA('acta', { ver }, true);
  };
  const t = resp?.totals;

  const grupos = new Map<string, AcceptanceCase[]>();
  for (const c of visibles) grupos.set(c.group, [...(grupos.get(c.group) ?? []), c]);
  const nota = actual && resp
    ? <NotaCaso key={actual.id} c={actual} observaciones={resp.observations.filter((o) => o.caseId === actual.id)} acciones={acciones} formAbierto={formObs === actual.id} alCerrarForm={() => setFormObs(null)} />
    : null;
  const veredicto = resp ? criterio(resp) : null;

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int">
          <ErrorLectura error={rec.error} alReintentar={rec.recargar} />
          <Encabezado titulo="Aceptación y acta">
            {cargando && <p class="anclaje">Leyendo el expediente…</p>}
            {resp && !resp.available && <p class="anclaje">Todavía no hay casos de aceptación</p>}
            {resp?.available && t && <Resumen t={t} />}
          </Encabezado>
          {aviso && (
            <div class="error" role="alert">
              <p>{aviso}</p>
              <button class="enlace" type="button" onClick={() => setAviso(null)}>Cerrar aviso</button>
            </div>
          )}

          {resp && !resp.available && (
            <div class="vacio">
              <p>El documento de pruebas de aceptación no tiene casos todavía. Crea el documento con <code>handover new pruebas-aceptacion</code> y escribe en su sección 5 los casos <code>PA-001</code>, <code>PA-002</code>…; aquí aparecerán para marcarlos como conformes o no.</p>
              <button class="boton sec" type="button" onClick={() => irA('expediente', { doc: 'pruebas-aceptacion' })}>Abrir el documento</button>
            </div>
          )}

          {resp?.available && t && (
            <section class="grupo" aria-labelledby="g-registro">
              <h2 id="g-registro">Registro de ejecución<span class="n-grupo">{casos.length}</span></h2>
              <p>Marca cada caso al ejecutarlo, en el orden del documento: un caso puede depender de los anteriores. Cada marca se guarda al instante en <code>acceptance.yaml</code>.</p>
              <div class="filtros">
                <div class="grupo-filtro" role="group" aria-label="Qué casos ver">
                  <button type="button" class="chip" aria-pressed={!todos} onClick={() => filtrar('')}>Pendientes <span class="cuenta-chip">{t.pending}</span></button>
                  <button type="button" class="chip" aria-pressed={todos} onClick={() => filtrar('todos')}>Todos <span class="cuenta-chip">{t.total}</span></button>
                </div>
              </div>
              {visibles.length === 0 && (
                <div class="vacio">
                  <p>No quedan casos pendientes: ejecutaste los {t.total}. Revisa abajo qué falta para firmar el acta.</p>
                  <button class="boton sec" type="button" onClick={() => document.getElementById('acta')?.scrollIntoView({ behavior: 'smooth' })}>Ir al acta</button>{' '}
                  <button class="enlace" type="button" onClick={() => filtrar('todos')}>{`Ver los ${t.total} casos`}</button>
                </div>
              )}
              {[...grupos.entries()].map(([grupo, lista]) => (
                <Fragment key={grupo}>
                  <h3 class="sub-grupo">{grupo}</h3>
                  <ul class="filas" role="listbox" aria-label={grupo} onKeyDown={sel.teclas}>
                    {lista.map((c) => (
                      <Fragment key={c.id}>
                        <FilaCaso c={c} elegido={sel.elegido === c.id} alElegir={sel.elegir} alMarcar={marcar} />
                        {sel.angosto && sel.elegido === c.id && nota && <li role="none" class="nota-en-fila">{nota}</li>}
                      </Fragment>
                    ))}
                  </ul>
                </Fragment>
              ))}
            </section>
          )}

          {trazaRec.datos?.available && <Trazabilidad data={trazaRec.datos} alElegirCaso={irACaso} />}

          {resp?.available && veredicto && (
            <section class="grupo" id="acta" aria-labelledby="g-acta">
              <h2 id="g-acta">Acta</h2>
              <p class={`criterio ${veredicto.cumple ? 'ok' : 'mal'}`}>{veredicto.texto}</p>
              {resp.finalCheck.length === 0 ? (
                <p>Nada impide firmar: <code>handover check --final</code> no encuentra errores.</p>
              ) : (
                <>
                  <p>{`Para firmar ${resp.finalCheck.length === 1 ? 'falta' : 'faltan'} ${plural(resp.finalCheck.length, 'condición', 'condiciones')}, según el chequeo final de la entrega:`}</p>
                  <Faltas lista={resp.finalCheck} />
                </>
              )}
              <p class="mas"><button class="enlace" type="button" onClick={() => irA('expediente', { doc: 'pruebas-aceptacion' })}>Ver el documento de pruebas de aceptación</button></p>
            </section>
          )}
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen" ref={sel.margenRef}>
        {!sel.angosto && (nota ? <div class="nota" style={{ top: `${sel.top}px` }}>{nota}</div> : resp?.available && !cargando && <p class="margen-vacio">{visibles.length ? 'Elige un caso para ver sus pasos y registrar lo que obtuviste.' : 'Muestra todos los casos para revisar uno ya ejecutado.'}</p>)}
      </aside>
    </>
  );
}
