import { useEffect, useRef, useState } from 'preact/hooks';
import type { FindingSeverity, FindingStatus, FindingView, ReviewItem } from '../../src/ui/contract';
import { ApiFailure, patchFinding, postReview } from './api';
import { useDatos } from './datos';
import { fechaDia } from './format';
import { decisionDe } from './tuyo';
import { conMarcas } from './vistas/comunes';

export const GRAVEDAD: Record<FindingSeverity, string> = { blocker: 'Bloqueante', high: 'Alta', medium: 'Media', low: 'Baja' };
const GRAVEDAD_FRASE: Record<FindingSeverity, string> = {
  blocker: 'Bloqueante: no se puede entregar mientras siga abierto',
  high: 'Gravedad alta',
  medium: 'Gravedad media',
  low: 'Gravedad baja',
};
const ETIQUETA_ESTADO: Array<[FindingStatus, string]> = [['open', 'Abierto'], ['fixed', 'Corregido'], ['accepted', 'Aceptado'], ['rejected', 'Rechazado']];

interface Acciones {
  alGuardar: () => void;
  alRecargar: () => void;
}

interface Valores {
  status: FindingStatus;
  fixCommit: string;
  note: string;
}

const valoresDe = (f: FindingView): Valores => ({ status: f.status, fixCommit: f.fixCommit ?? '', note: f.note ?? '' });
const iguales = (a: Valores, b: Valores): boolean => a.status === b.status && a.fixCommit === b.fixCommit && a.note === b.note;

/** El editor corto de un hallazgo. Si el archivo cambia mientras se edita, lo escrito se conserva y se avisa. */
export function Editor({ f, etag, alGuardar, alRecargar }: { f: FindingView; etag: string | null } & Acciones) {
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

type Opcion = 'agent' | 'person' | 'accepted' | 'rejected';

const OPCIONES: Array<{ id: Opcion; nombre: string; explica: string; campo: string | null; obligatorio: boolean }> = [
  { id: 'agent', nombre: 'Que lo corrija el agente', explica: 'Cambia el código del producto, corre las pruebas y hace un commit sin subirlo. Lo recibe en su encargo.', campo: 'Comentario para el agente (opcional)', obligatorio: false },
  { id: 'person', nombre: 'Lo corrijo yo', explica: 'Queda como tuyo. Cuando hagas el commit de la corrección, márcalo como Corregido y anota el commit.', campo: null, obligatorio: false },
  { id: 'accepted', nombre: 'Entregar así, como limitación conocida', explica: 'El cliente lo verá en la tabla de hallazgos de los documentos como «Aceptado». Tu motivo queda anotado en findings.yaml y no se imprime.', campo: 'Motivo para entregar así', obligatorio: true },
  { id: 'rejected', nombre: 'No es un problema', explica: 'Se cierra como «Rechazado», y así aparece en la tabla de hallazgos de los documentos. El motivo queda anotado en findings.yaml.', campo: 'Motivo por el que no es un problema', obligatorio: true },
];

/** «¿Qué hacemos con esto?»: cuatro salidas excluyentes. Lo escrito nunca se pierde si algo falla. */
function Decision({ f, etag, alGuardar, alRecargar, alDecidir }: { f: FindingView; etag: string | null; alDecidir?: (resumen: string) => void } & Acciones) {
  const { state, notas, decidido } = useDatos();
  const interna = !!state?.internal;
  const actual = decisionDe(notas, f.id);
  const [elegida, setElegida] = useState<Opcion | null>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Tras un conflicto, la versión que devolvió el servidor, hasta que llegue la lectura nueva. */
  const [fresco, setFresco] = useState<{ viejo: string | null; etag: string; f: FindingView } | null>(null);
  const vigente = fresco && fresco.viejo === etag ? fresco : { etag, f };
  const opcion = elegida ?? actual?.decision ?? null;
  const info = OPCIONES.find((o) => o.id === opcion);
  const escrito = texto ?? (opcion === 'agent' && actual?.decision === 'agent' ? (actual.reply ?? '') : '');
  const corrige = opcion === 'agent' || opcion === 'person';
  const plazo = fecha ?? actual?.due ?? '';
  const sinCambios = !!actual && opcion === actual.decision && escrito.trim() === (opcion === 'agent' ? (actual.reply ?? '') : '') && plazo === (actual.due ?? '');
  const falta = !info || (info.obligatorio && !escrito.trim()) || sinCambios;

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    if (!info || falta || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      if (info.id === 'agent' || info.id === 'person') {
        const comentario = info.campo ? escrito.trim() : '';
        const nota: ReviewItem = await postReview({
          kind: 'edit-request',
          decision: info.id,
          target: { document: null, file: 'findings.yaml', line: null, sha256: null, finding: f.id },
          prompt: f.title,
          ...(comentario ? { reply: comentario } : {}),
          ...(plazo ? { due: plazo } : {}),
        });
        decidido(nota);
      } else {
        const motivo = escrito.trim();
        await patchFinding(f.id, vigente.etag, { status: info.id, note: vigente.f.note ? `${vigente.f.note.trimEnd()}\n${motivo}` : motivo });
      }
      setElegida(null);
      setTexto(null);
      setFecha(null);
      alDecidir?.(`${f.id}: ${info.nombre.toLowerCase()}`);
      alGuardar();
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 409) {
        const actuales = e.actual?.current as FindingView[] | undefined;
        const nuevo = actuales?.find((x) => x.id === f.id);
        if (nuevo && e.actual?.etag) setFresco({ viejo: etag, etag: e.actual.etag, f: nuevo });
        alRecargar();
        setError('findings.yaml cambió mientras decidías. No se guardó; lo que escribiste sigue aquí. Revisa el hallazgo y guarda otra vez.');
      } else {
        setError(`${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} No se guardó tu decisión; vuelve a intentarlo.`);
      }
    } finally {
      setGuardando(false);
    }
  };

  const nombre = `decision-${f.id}`;
  return (
    <>
      <form class="decision" onSubmit={guardar}>
        <fieldset disabled={guardando}>
          <legend>¿Qué hacemos con esto?</legend>
          {OPCIONES.map((o) => (
            <label key={o.id} class={opcion === o.id ? 'elegida' : ''}>
              <input type="radio" name={nombre} value={o.id} checked={opcion === o.id} onChange={() => { setElegida(o.id); setTexto(null); setError(null); }} />
              <span><strong>{o.nombre}</strong><span class="ayuda">{interna ? o.explica.replace('El cliente lo verá', 'Se verá') : o.explica}</span></span>
            </label>
          ))}
        </fieldset>
        {info?.campo && (
          <label class="decision-texto">
            <span>{info.campo}</span>
            <textarea rows={3} value={escrito} required={info.obligatorio} onInput={(e) => setTexto(e.currentTarget.value)} />
          </label>
        )}
        {corrige && (
          <fieldset class="plazo">
            <legend class="sr">Plazo de la corrección</legend>
            <label class="decision-texto">
              <span>Fecha prevista (opcional, sale en el acta)</span>
              <input type="date" value={plazo === 'open' ? '' : plazo} disabled={plazo === 'open'} onInput={(e) => setFecha(e.currentTarget.value)} />
            </label>
            <label class="casilla">
              <input type="checkbox" checked={plazo === 'open'} onChange={(e) => setFecha(e.currentTarget.checked ? 'open' : '')} />
              <span>La fecha queda por acordar{interna ? '' : ' con el cliente'}</span>
            </label>
          </fieldset>
        )}
        {error && <p class="mal" role="alert">{error}</p>}
        <button class="boton" type="submit" disabled={falta || guardando}>{guardando ? 'Guardando…' : 'Guardar decisión'}</button>
      </form>
      {actual && (
        <p class="anotada" role="status">
          {actual.decision === 'agent'
            ? <><strong>Decidiste: que lo corrija el agente.</strong> Falta que lo haga: va en su encargo.{actual.reply ? ` Tu comentario: ${actual.reply}` : ''}</>
            : <><strong>Decidiste: lo corriges tú.</strong> Falta el commit de la corrección.</>}
        </p>
      )}
      {actual?.decision === 'person' && <Editor f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} />}
    </>
  );
}

/** La decisión de un hallazgo medio o bajo, plegada: está si hace falta. */
function DecisionMenor(props: { f: FindingView; etag: string | null; alDecidir?: (resumen: string) => void } & Acciones) {
  const { notas } = useDatos();
  const [abierta, setAbierta] = useState(!!decisionDe(notas, props.f.id));
  return (
    <details class="mas-edicion" open={abierta} onToggle={(e) => setAbierta(e.currentTarget.open)}>
      <summary>Decidir qué se hace y para cuándo</summary>
      {abierta && <Decision {...props} />}
    </details>
  );
}

/** Un hallazgo entero y, si sigue abierto y es grave, la decisión. */
export function FichaHallazgo({ f, etag, alGuardar, alRecargar, alDecidir, editor = true }: { f: FindingView; etag: string | null; alDecidir?: (resumen: string) => void; editor?: boolean } & Acciones) {
  const { notas } = useDatos();
  const decidible = f.status === 'open' && (f.severity === 'blocker' || f.severity === 'high');
  /** Los demás abiertos se pueden decidir (el acta lo imprime), pero no se les exige. */
  const menor = f.status === 'open' && !decidible;
  const corrigeYo = decisionDe(notas, f.id)?.decision === 'person';
  return (
    <>
      <p class={`gravedad-frase g-${f.severity}`}>{GRAVEDAD_FRASE[f.severity]}</p>
      <h2>{f.id} {conMarcas(f.title)}</h2>
      <dl class="hechos">
        <dt>Qué pasa</dt>
        <dd>{f.description || f.note ? conMarcas([f.description, f.note].filter(Boolean).join('\n')) : 'El hallazgo no trae más explicación que su título.'}</dd>
        {f.area && <><dt>Dónde</dt><dd>{conMarcas(f.area)}</dd></>}
        <dt>Cómo se comprobó</dt>
        <dd>{f.verified ? `${f.verified.method} (${fechaDia(f.verified.date)})` : 'No hay una comprobación registrada.'}</dd>
      </dl>
      {decidible && <Decision key={f.id} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} alDecidir={alDecidir} />}
      {menor && <DecisionMenor key={`menor-${f.id}`} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} alDecidir={alDecidir} />}
      {editor && !(decidible && corrigeYo) && (
        decidible
          ? <details class="mas-edicion"><summary>Editar estado, commit y nota</summary><Editor key={f.id} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} /></details>
          : <Editor key={f.id} f={f} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} />
      )}
    </>
  );
}
