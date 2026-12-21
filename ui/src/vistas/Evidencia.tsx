import { useState } from 'preact/hooks';
import type { EvidenceItem, InboxItem } from '../../../src/ui/contract';
import { getEvidence } from '../api';
import { useDatos } from '../datos';
import { plural } from '../format';
import { KitBoton, Salida, useMedia } from '../pendientes';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Encabezado, ErrorLectura } from './comunes';

type MarcaEvidencia = 'fresh' | 'stale' | 'missing' | 'orphan' | 'recipe';

export function marcaDe(e: EvidenceItem): { clave: MarcaEvidencia; texto: string } {
  if (e.state === 'missing') return { clave: 'missing', texto: 'Falta' };
  if (e.state === 'stale') return { clave: 'stale', texto: 'Desactualizada' };
  if (e.orphan) return { clave: 'orphan', texto: 'Huérfana' };
  if (e.missingRecipe) return { clave: 'recipe', texto: 'Sin receta' };
  return { clave: 'fresh', texto: 'Vigente' };
}

export const requiereAtencion = (e: EvidenceItem): boolean => marcaDe(e).clave !== 'fresh';

const EXPLICA: Record<MarcaEvidencia, string> = {
  fresh: 'Corresponde al commit entregado.',
  stale: 'Cambió lo que la genera después de tomarla. Vuelve a generarla para que muestre la versión entregada.',
  missing: 'El documento la usa, pero el archivo no está en el paquete.',
  orphan: 'La imagen está en la carpeta, pero ningún documento la usa. Bórrala o enlázala desde un documento.',
  recipe: 'El documento la usa, pero no tiene receta de recaptura. Agrega una receta para poder volver a tomarla.',
};

const ID_REGENERAR: InboxItem = {
  id: 'evidencia-diagramas',
  owner: 'kit',
  rule: 'diagrams',
  document: null,
  title: 'Regenerar diagramas',
  detail: null,
  file: null,
  line: null,
  excerpt: null,
  occurrences: 1,
  action: { name: 'diagrams', args: [], label: 'Regenerar diagramas' },
};

function Copiar({ texto }: { texto: string }) {
  const [estado, setEstado] = useState<'' | 'ok' | 'error'>('');
  const copiar = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado('ok');
    } catch {
      setEstado('error');
    }
  };
  return (
    <>
      <button class="boton sec" type="button" onClick={() => void copiar()}>Copiar el comando</button>
      <span role="status" class={`ayuda ${estado === 'error' ? 'aviso-error' : 'aviso-ok'}`}>
        {estado === 'ok' ? ' Copiado.' : estado === 'error' ? ' No se pudo copiar. Selecciona el comando y cópialo a mano.' : ''}
      </span>
    </>
  );
}

function Vista({ e, grande }: { e: EvidenceItem; grande?: boolean }) {
  const [fallo, setFallo] = useState(false);
  if (e.state === 'missing' || fallo) return <div class={`miniatura-vacia ${grande ? 'grande' : ''}`}>No hay imagen en el paquete</div>;
  return <img class={grande ? 'vista-grande' : ''} src={e.url} alt={grande ? `Vista grande de ${e.file}` : ''} loading="lazy" width={e.width ?? undefined} height={e.height ?? undefined} onError={() => setFallo(true)} />;
}

function NotaEvidencia({ e }: { e: EvidenceItem }) {
  const m = marcaDe(e);
  const comando = e.kind === 'capture' && e.source ? `handover recapture --only ${e.source}` : null;
  return (
    <div class="nota-int">
      <div class="vista-marco"><Vista key={e.file} e={e} grande /></div>
      <p class="ref"><code title={e.file}>{e.file}</code>{e.width && e.height ? `, ${e.width} por ${e.height} px` : ''}</p>
      <p class="texto-margen"><strong class={`marca-txt ${m.clave}`}>{m.texto}.</strong> {EXPLICA[m.clave]}</p>
      <p class="ayuda">
        {e.kind === 'diagram'
          ? <>Se genera desde <code>{e.source ?? 'un archivo de diagrama'}</code>.</>
          : e.source ? <>Se toma con la receta <code>{e.source}</code>.</> : 'No hay una receta que la tome.'}
      </p>
      {e.kind === 'diagram' && (
        <div>
          <p class="ayuda comando"><code>handover diagrams</code></p>
          <KitBoton item={ID_REGENERAR} />
          <Salida item={ID_REGENERAR} />
        </div>
      )}
      {e.kind === 'capture' && comando && (
        <div>
          <pre class="comando"><code>{comando}</code></pre>
          <Copiar texto={comando} />
          <p class="ayuda">Necesita las credenciales de prueba de tu entorno, así que no se ejecuta desde aquí. Córrelo en tu terminal.</p>
        </div>
      )}
    </div>
  );
}

export function Evidencia() {
  const { state } = useDatos();
  const { params } = useRuta();
  const { datos, error, cargando, recargar } = useRecurso(getEvidence, ['evidence']);
  const [elegida, setElegida] = useState<string | null>(null);
  const angosto = useMedia('(max-width: 1100px)');
  const todas = params.get('ver') === 'todas';
  const items = datos?.items ?? [];
  const atencion = items.filter(requiereAtencion);
  const visibles = todas ? items : atencion;
  const actual = visibles.find((i) => i.file === elegida) ?? visibles[0] ?? null;
  const filtrar = (ver: string): void => irA('evidencia', { ver }, true);

  const grupos = new Map<string, EvidenceItem[]>();
  for (const i of visibles) grupos.set(i.document, [...(grupos.get(i.document) ?? []), i]);
  const titulo = (tipo: string): string => state?.folios.find((f) => f.type === tipo)?.title ?? tipo;

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1}>
        <div class="hoja-int hoja-ancha">
          <ErrorLectura error={error} alReintentar={recargar} />
          <Encabezado titulo="Evidencia visual">
            <p class="anclaje" aria-live="polite">
              {cargando && !datos ? 'Leyendo el expediente…' : `${plural(items.length, 'imagen', 'imágenes')}, ${atencion.length === 0 ? 'ninguna requiere atención' : `${atencion.length} ${atencion.length === 1 ? 'requiere' : 'requieren'} atención`}`}
            </p>
          </Encabezado>

          <div class="filtros">
            <div class="grupo-filtro" role="group" aria-label="Qué imágenes ver">
              <button type="button" class="chip" aria-pressed={!todas} onClick={() => filtrar('')}>Requieren atención <span class="cuenta-chip">{atencion.length}</span></button>
              <button type="button" class="chip" aria-pressed={todas} onClick={() => filtrar('todas')}>Todas <span class="cuenta-chip">{items.length}</span></button>
            </div>
          </div>

          {!cargando && items.length === 0 && (
            <div class="vacio">
              <p>El expediente no tiene capturas ni diagramas. Agrega imágenes en la carpeta <code>captures</code> o <code>diagramas</code> de un documento y vuelve a compilarlo.</p>
            </div>
          )}
          {!cargando && items.length > 0 && visibles.length === 0 && (
            <div class="vacio">
              <p>Ninguna imagen requiere atención: todas están vigentes y los documentos las usan.</p>
              <button class="boton sec" type="button" onClick={() => filtrar('todas')}>{`Ver las ${items.length} imágenes`}</button>
            </div>
          )}

          {[...grupos.entries()].map(([tipo, lista]) => (
            <section class="grupo" key={tipo} aria-labelledby={`ev-${tipo}`}>
              <h2 id={`ev-${tipo}`}>{titulo(tipo)}<span class="n-grupo">{lista.length}</span></h2>
              <ul class="contactos">
                {lista.map((e) => {
                  const m = marcaDe(e);
                  const sel = actual?.file === e.file;
                  return (
                    <li key={e.file}>
                      <button type="button" class={`miniatura ${sel ? 'elegida' : ''}`} aria-pressed={sel} onClick={() => setElegida(e.file)}>
                        <span class="marco"><Vista e={e} /><span class={`esquina ${m.clave}`}>{m.texto}</span></span>
                        <span class="nombre-archivo mono">{e.file.split('/').pop()}</span>
                        <span class="sr">{e.kind === 'diagram' ? 'Diagrama' : 'Captura'}, {m.texto.toLowerCase()}</span>
                      </button>
                    </li>
                  );
                })}
                {angosto && actual && actual.document === tipo && <li class="nota-en-fila nota-ancha"><NotaEvidencia e={actual} /></li>}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen">
        {!angosto && (actual ? <div class="nota nota-fija"><NotaEvidencia e={actual} /></div> : !cargando && <p class="margen-vacio">Elige una imagen para verla en grande y ver de dónde sale.</p>)}
      </aside>
    </>
  );
}
