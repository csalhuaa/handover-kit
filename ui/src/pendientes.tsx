import { useEffect, useState } from 'preact/hooks';
import type { InboxItem, Owner, ReviewItem } from '../../src/ui/contract';
import { ApiFailure, getFile, postReview } from './api';
import { comando } from './acciones';
import { BotonAccion } from './consola';
import { useDatos } from './datos';
import { FormEntrega } from './entrega';
import { FichaHallazgo } from './hallazgo';
import { rutaCorta, tituloPendiente } from './format';
import { CampoNota } from './globo';
import { irA } from './router';
import { conMarcas } from './vistas/comunes';

/** Salidas que no exigen saber el dato; el agente sabe qué hacer con cada una (guide/review.md). */
export const RAPIDAS = ['No aplica', 'Lo define el cliente'] as const;

export const DUENO: Record<Owner, string> = { human: 'Te toca a ti', agent: 'Le toca al agente', kit: 'Lo resuelve el kit' };

interface Fragmento {
  inicio: number;
  lineas: string[];
  sha256: string | null;
  error: string | null;
}

/** Guarda la respuesta a un dato que falta; devuelve el mensaje de error o null. */
export async function responder(destino: { document: string | null; file: string | null; line: number | null; sha256?: string | null }, pregunta: string, respuesta: string, inboxId?: string, alGuardar?: (n: ReviewItem) => void): Promise<string | null> {
  try {
    const nota = await postReview({
      kind: 'answer',
      target: { document: destino.document, file: destino.file, line: destino.line, sha256: destino.sha256 ?? null },
      prompt: pregunta,
      reply: respuesta,
      ...(inboxId ? { inboxId } : {}),
    });
    alGuardar?.(nota);
    return null;
  } catch (e) {
    return `${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} No se guardó tu respuesta; vuelve a intentarlo.`;
  }
}

/** El detalle de un pendiente: de dónde sale, el texto alrededor y la respuesta o la acción. */
export function DetallePendiente({ item, alResolver }: { item: InboxItem; alResolver?: () => void }) {
  const { recargar, respondido, state, notas, hallazgos } = useDatos();
  const [frag, setFrag] = useState<Fragmento | null>(null);
  const folio = state?.folios.find((f) => f.type === item.document);
  const nota = item.reviewId ? notas.find((n) => n.id === item.reviewId) : undefined;

  useEffect(() => {
    setFrag(null);
    if (!item.file || !item.line) return;
    let vigente = true;
    getFile(item.file, item.line)
      .then((s) => vigente && setFrag({ inicio: s.startLine, lineas: s.lines, sha256: s.sha256, error: null }))
      .catch((e: unknown) => vigente && setFrag({ inicio: item.line ?? 1, lineas: [], sha256: null, error: e instanceof ApiFailure ? e.message : 'No se pudo leer el archivo.' }));
    return () => {
      vigente = false;
    };
  }, [item.id, item.file, item.line]);

  const enviar = async (texto: string): Promise<string | null> => {
    const fallo = await responder({ ...item, sha256: frag?.sha256 }, item.title, texto, item.id, (n) => respondido(item.id, n));
    if (!fallo) {
      recargar();
      alResolver?.();
    }
    return fallo;
  };

  const hayFragmento = frag && frag.lineas.length > 0;
  const hallazgo = item.finding ? hallazgos?.findings.find((f) => f.id === item.finding) : undefined;
  if (hallazgo) {
    return (
      <div class="detalle">
        <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
        <FichaHallazgo key={hallazgo.id} f={hallazgo} etag={hallazgos?.etag ?? null} alGuardar={recargar} alRecargar={recargar} alDecidir={() => alResolver?.()} />
      </div>
    );
  }
  if (item.rule === 'high-findings') {
    return (
      <div class="detalle">
        <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
        <h2>{item.title}</h2>
        <p>{item.detail}</p>
        <p><button class="boton" type="button" onClick={() => irA('hallazgos', { filtro: 'graves' })}>Decidirlos uno tras otro</button></p>
      </div>
    );
  }
  if (item.rule === 'agreement-pending') {
    return (
      <div class="detalle">
        <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
        <h2>{item.title}</h2>
        <p>{item.detail}</p>
        <p><button class="boton" type="button" onClick={() => irA('hallazgos')}>Ir a Hallazgos</button></p>
      </div>
    );
  }
  if (item.rule === 'delivery-plan') {
    return (
      <div class="detalle">
        <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
        <h2>{item.title}</h2>
        <p>{item.detail}. Los documentos las imprimen como preguntas.</p>
        <p><button class="boton" type="button" onClick={() => irA('decisiones')}>Ir a Decisiones</button></p>
      </div>
    );
  }
  if (item.rule === 'delivery-data') {
    return (
      <div class="detalle">
        <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
        <h2>{item.title}</h2>
        <FormEntrega />
      </div>
    );
  }
  return (
    <div class="detalle">
      <p class={`dueno ${item.owner}`}>{DUENO[item.owner]}</p>
      <h2>{conMarcas(tituloPendiente(item))}</h2>
      {item.detail && <p>{item.detail}</p>}
      {item.places && <p class="ayuda">La misma respuesta sirve para {item.places.length} lugares: {[...new Set(item.places.map((p) => state?.folios.find((f) => f.type === p.document)?.title ?? 'el paquete'))].join(', ')}.</p>}

      {nota && <p class="anotada"><strong>Tu respuesta:</strong> {nota.reply ?? nota.prompt} <span class="ayuda">Falta que el agente la lleve al documento.</span></p>}

      {item.plan && !nota && (
        <p>
          {item.plan.done ? 'Ya lo respondiste en Decisiones. Falta que el agente reemplace la marca; va en su encargo.' : 'Esto se responde una sola vez en Decisiones.'}{' '}
          <button class={item.plan.done ? 'enlace' : 'boton'} type="button" onClick={() => irA('decisiones', { parte: item.plan!.part })}>{item.plan.done ? 'Ver la decisión' : 'Responder en Decisiones'}</button>
        </p>
      )}
      {item.owner === 'human' && (
        <CampoNota
          key={item.id}
          etiqueta={nota ? 'Cambiar la respuesta' : 'Escribe el dato que falta'}
          ayuda="Ctrl+Intro para guardar"
          rapidas={item.rule === 'open-question' && !nota ? RAPIDAS : []}
          boton="Guardar"
          enviar={enviar}
          enfocar={false}
        />
      )}
      {item.owner === 'agent' && !item.plan && !nota && <p class="ayuda">Lo corrige el agente. Va incluido en su encargo.</p>}
      {item.owner === 'kit' && item.action && (
        <div class="fila-botones">
          <BotonAccion accion={item.action} clase="boton" />
          <code>{comando(item.action)}</code>
        </div>
      )}

      {(hayFragmento || item.excerpt) && (
        <blockquote class="fragmento" aria-label="Fragmento del archivo">
          {hayFragmento
            ? frag.lineas.map((l, k) => {
                if (!l.trim()) return null;
                const n = frag.inicio + k;
                return (
                  <div class={`linea ${n === item.line ? 'foco' : ''}`} key={n}>
                    <span class="num" aria-hidden="true">{n}</span>
                    <span class="txt">{conMarcas(l) || ' '}</span>
                  </div>
                );
              })
            : <div class="linea foco"><span class="txt">{conMarcas(item.excerpt ?? '')}</span></div>}
        </blockquote>
      )}
      {frag?.error && <p class="ayuda mal">{frag.error} Se muestra el texto guardado.</p>}
      {(item.file || folio) && (
        <p class="ref">
          {item.file && <code title={item.file}>{rutaCorta(item.file)}{item.line ? `:${item.line}` : ''}</code>}
          {folio && <button class="enlace" type="button" onClick={() => irA('expediente', { doc: folio.type, ...(item.file && item.line ? { en: `${item.file}:${item.line}` } : {}) })}>Ver en {folio.title}</button>}
        </p>
      )}
    </div>
  );
}
