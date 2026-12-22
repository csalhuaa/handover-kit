import { useState } from 'preact/hooks';
import type { EvidenceItem } from '../../../src/ui/contract';
import { getEvidence } from '../api';
import { BotonAccion } from '../consola';
import { useDatos } from '../datos';
import { marcaDe, requiereAtencion } from '../evidencia';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Visor } from '../visor';
import { Encabezado, ErrorLectura } from './comunes';

const FILTROS: Array<{ id: string; nombre: string; pasa: (e: EvidenceItem) => boolean }> = [
  { id: '', nombre: 'Todas', pasa: () => true },
  { id: 'capturas', nombre: 'Capturas', pasa: (e) => e.kind === 'capture' },
  { id: 'diagramas', nombre: 'Diagramas', pasa: (e) => e.kind === 'diagram' },
  { id: 'atencion', nombre: 'Requieren atención', pasa: requiereAtencion },
];

function Miniatura({ e }: { e: EvidenceItem }) {
  const [fallo, setFallo] = useState(false);
  if (e.state === 'missing' || fallo) return <span class="sin-imagen">Falta el archivo</span>;
  return <img src={e.url} alt="" loading="lazy" decoding="async" onError={() => setFallo(true)} />;
}

export function Evidencia() {
  const { state } = useDatos();
  const { params } = useRuta();
  const { datos, error, cargando, recargar } = useRecurso(getEvidence, ['evidence']);
  const [abierta, setAbierta] = useState<string | null>(null);
  const items = datos?.items ?? [];
  const filtro = FILTROS.find((f) => f.id === (params.get('ver') ?? '')) ?? FILTROS[0];
  const visibles = items.filter(filtro.pasa);
  const grupos = new Map<string, EvidenceItem[]>();
  for (const i of visibles) grupos.set(i.document, [...(grupos.get(i.document) ?? []), i]);
  const enOrden = [...grupos.values()].flat();
  const titulo = (tipo: string): string => state?.folios.find((f) => f.type === tipo)?.title ?? tipo;

  return (
    <main class="hoja" id="contenido" tabIndex={-1}>
      <div class="hoja-int ancha">
        <ErrorLectura error={error} alReintentar={recargar} />
        <Encabezado titulo="Capturas y diagramas" acciones={items.some((i) => i.kind === 'diagram') && <BotonAccion accion={{ name: 'diagrams', args: [], label: 'Regenerar diagramas' }} icono="compilar" />} />
        <div class="filtros">
          <div class="pestanas" role="group" aria-label="Qué imágenes ver">
            {FILTROS.map((f) => (
              <button key={f.id} type="button" aria-pressed={f === filtro} onClick={() => irA('evidencia', { ver: f.id }, true)}>{f.nombre} <span class="cuenta">{items.filter(f.pasa).length}</span></button>
            ))}
          </div>
        </div>
        {cargando && !datos && <p class="explica">Leyendo las imágenes…</p>}
        {!cargando && visibles.length === 0 && <p class="explica">{items.length === 0 ? 'Los documentos no tienen capturas ni diagramas todavía. El agente los agrega al escribir los manuales.' : filtro.id === 'atencion' ? 'Ninguna imagen requiere atención: todas están vigentes y en uso.' : 'No hay imágenes de este tipo.'}</p>}

        {[...grupos.entries()].map(([tipo, lista]) => (
          <section class="grupo" key={tipo} aria-labelledby={`ev-${tipo}`}>
            <h2 id={`ev-${tipo}`}>{titulo(tipo)}<span class="cuenta">{lista.length}</span></h2>
            <ul class="contactos">
              {lista.map((e) => {
                const m = marcaDe(e);
                const nombre = e.usedIn[0]?.caption ?? e.file.split('/').pop() ?? e.file;
                return (
                  <li key={e.file}>
                    <button type="button" class={`miniatura ${e.kind === 'diagram' ? 'diagrama' : ''}`} onClick={() => setAbierta(e.file)}>
                      <span class="marco"><Miniatura e={e} /></span>
                      <span class="pie">{nombre}</span>
                      {m.clave !== 'fresh' && <span class={`etiqueta ${m.clave}`}>{m.texto}</span>}
                      <span class="sr">. Abrir en el visor</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {abierta && <Visor items={enOrden} inicial={abierta} alCerrar={() => setAbierta(null)} />}
    </main>
  );
}
