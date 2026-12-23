import { Fragment } from 'preact';
import { useEffect } from 'preact/hooks';
import type { InboxItem, Owner } from '../../../src/ui/contract';
import { BotonAccion } from '../consola';
import { useDatos } from '../datos';
import { Encargo } from '../encargo';
import { useLista } from '../lista';
import { Panel } from '../panel';
import { DetallePendiente } from '../pendientes';
import { plural, tituloPendiente } from '../format';
import { irA, useRuta } from '../router';
import { cuentaTuya } from '../tuyo';
import { conMarcas, Encabezado, ErrorLectura } from './comunes';

const SIN_DOC = '_sin';
const PRIMERO = '_primero';

/** Bloqueantes, graves sin decidir y datos de la entrega, en ese orden; null para lo demás. */
const urgencia = (i: InboxItem): number | null => {
  if (i.finding) return i.decision === 'person' ? null : 0;
  const n = ['high-findings', 'delivery-data', 'delivery-plan', 'agreement-pending'].indexOf(i.rule);
  return n < 0 ? null : n + 1;
};
const DUENOS: Array<{ id: Owner; nombre: string; explica: string; vacio: string }> = [
  { id: 'human', nombre: 'Tuyos', explica: 'Decisiones y datos que solo tú puedes dar. Se guardan en el paquete y el agente los lleva a los documentos.', vacio: 'No tienes nada por responder.' },
  { id: 'agent', nombre: 'Del agente', explica: 'Texto por completar o corregir. Copia el encargo y pégalo en tu agente.', vacio: 'El agente no tiene correcciones pendientes.' },
  { id: 'kit', nombre: 'Del kit', explica: 'Pasos mecánicos que se corren desde aquí.', vacio: 'No hay pasos mecánicos pendientes.' },
];

export function Bandeja() {
  const { state, items, error, cargando, recargar, setup } = useDatos();
  const { params } = useRuta();
  const pedido = params.get('id');
  const delPedido = items.find((i) => i.id === pedido)?.owner;
  const dueno = delPedido ?? ((params.get('owner') || DUENOS.find((d) => items.some((i) => i.owner === d.id))?.id || 'human') as Owner);
  const doc = pedido ? '' : (params.get('doc') ?? '');
  const info = DUENOS.find((d) => d.id === dueno) ?? DUENOS[0];

  const enDoc = (i: InboxItem): boolean => !doc || (doc === SIN_DOC ? i.document === null : i.document === doc);
  const propios = items.filter((i) => i.owner === dueno && enDoc(i));
  // Agrupados por documento, en el orden del acta; dentro, lo que falta responder va primero.
  const orden = [...(state?.folios.map((f) => f.type as string | null) ?? []), null];
  const contestadaAlFinal = (a: InboxItem, b: InboxItem): number => Number(!!a.reviewId) - Number(!!b.reviewId);
  // En lo tuyo, lo grave del paquete va antes que las preguntas de cada documento.
  const primero = dueno === 'human' ? propios.filter((i) => urgencia(i) !== null).sort((a, b) => contestadaAlFinal(a, b) || urgencia(a)! - urgencia(b)!) : [];
  const grupos = [
    { tipo: PRIMERO as string | null, titulo: 'Primero', lista: primero },
    ...orden.map((t) => ({ tipo: t, titulo: state?.folios.find((f) => f.type === t)?.title ?? 'Todo el paquete', lista: propios.filter((i) => !primero.includes(i) && (state?.folios.some((f) => f.type === i.document) ? i.document : null) === t).sort(contestadaAlFinal) })),
  ].filter((g) => g.lista.length > 0);
  const filas = grupos.flatMap((g) => g.lista);
  const sel = useLista(filas.map((i) => i.id));
  const actual = filas.find((i) => i.id === sel.elegido) ?? null;
  const sinEscribir = state?.folios.filter((f) => f.content === 'template').length ?? 0;
  const contestadas = propios.filter((i) => i.reviewId).length;
  const filtrar = (owner: string, documento: string): void => irA('bandeja', { owner, doc: documento }, true);

  useEffect(() => {
    if (pedido) sel.irA(pedido);
  }, [pedido, items.length]);

  const siguiente = (): void => {
    const i = filas.findIndex((x) => x.id === actual?.id);
    const s = [...filas.slice(i + 1), ...filas.slice(0, Math.max(i, 0))].find((x) => !x.reviewId);
    if (s) sel.irA(s.id);
  };
  const detalle = actual && <DetallePendiente key={actual.id} item={actual} alResolver={siguiente} />;

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int">
          <ErrorLectura error={error} alReintentar={recargar} />
          <Encabezado titulo="Por resolver" />
          <div class="filtros">
            <div class="pestanas" role="group" aria-label="Responsable">
              {DUENOS.map((d) => (
                <button key={d.id} type="button" aria-pressed={dueno === d.id} onClick={() => filtrar(d.id, doc)}>
                  {d.nombre} <span class="cuenta">{d.id === 'human' ? cuentaTuya(items.filter(enDoc)).total : items.filter((i) => i.owner === d.id && !i.reviewId && enDoc(i)).length}</span>
                </button>
              ))}
            </div>
            <label class="campo-filtro">
              <span class="sr">Documento</span>
              <select value={doc} onChange={(e) => filtrar(dueno, e.currentTarget.value)}>
                <option value="">Todos los documentos</option>
                {state?.folios.map((f) => <option key={f.type} value={f.type}>{f.title}</option>)}
                {items.some((i) => i.document === null) && <option value={SIN_DOC}>Todo el paquete</option>}
              </select>
            </label>
          </div>
          <p class="explica" aria-live="polite">
            {cargando && !state ? 'Leyendo la entrega…' : propios.length ? (info.id === 'agent' && setup?.agent ? 'Texto por completar o corregir. Vuelve al chat y escribe «listo».' : info.explica) : doc ? `${info.vacio.replace('.', '')} en este documento.` : info.vacio}
            {dueno === 'human' && sinEscribir > 0 && ` ${sinEscribir === 1 ? 'Un documento sigue' : `${sinEscribir} documentos siguen`} sin escribir; sus preguntas aparecerán cuando el agente los redacte.`}
            {dueno === 'human' && contestadas > 0 && ` Ya respondiste ${contestadas} de ${propios.length}.`}
          </p>
          {dueno === 'agent' && propios.length > 0 && <Encargo />}

          {grupos.map((g) => (
            <section class="grupo" key={g.tipo ?? SIN_DOC} aria-label={g.titulo}>
              <h2>{g.titulo}<span class="cuenta">{g.lista.length}</span></h2>
              <ul class="filas" role="listbox" aria-label={g.titulo} onKeyDown={sel.teclas}>
                {g.lista.map((it) => (
                  <Fragment key={it.id}>
                    <li class={`fila ${it.reviewId ? 'contestada' : ''}`} {...sel.fila(it.id)}>
                      <span class="titulo">{conMarcas(tituloPendiente(it))}</span>
                      <span class="cuantos">{it.reviewId ? 'Respondida' : it.rule === 'delivery-data' ? plural(it.occurrences, 'dato', 'datos') : it.finding ? (it.decision === 'person' ? 'Lo corriges tú' : it.decision === 'agent' ? 'Aprobado' : 'Por decidir') : it.occurrences > 1 ? `${it.occurrences} menciones` : it.line ? `línea ${it.line}` : ''}</span>
                    </li>
                    {sel.angosto && actual?.id === it.id && <li role="none" class="detalle-en-fila">{detalle}</li>}
                  </Fragment>
                ))}
              </ul>
            </section>
          ))}
          {dueno === 'kit' && propios.length > 1 && <p><BotonAccion accion={{ name: 'build', args: ['--all'], label: 'Compilar todo' }} icono="compilar" /></p>}
        </div>
      </main>
      {!sel.angosto && detalle && <Panel id="bandeja" etiqueta="Detalle del pendiente" inicial={440}>{detalle}</Panel>}
    </>
  );
}
