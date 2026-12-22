import { createContext } from 'preact';
import { useContext, useState } from 'preact/hooks';
import type { ToolsResponse, ToolStatus } from '../../../src/ui/contract';
import { ApiFailure, getTools } from '../api';
import { BotonCopiar } from '../encargo';
import { conMarcas, Encabezado, ErrorLectura } from './comunes';
import type { Recurso } from '../recurso';

/** Una sola lectura para la pantalla y la cuenta de la barra lateral. */
export const HerramientasCtx = createContext<Recurso<ToolsResponse>>({ datos: null, error: null, cargando: true, recargar: () => {} });

/** Las que la entrega necesita y no están. */
export const faltanNecesarias = (r: ToolsResponse | null): number =>
  r?.tools.filter((t) => !t.ready && (t.need === 'required' || t.need === 'used')).length ?? 0;

const GRUPOS: Array<{ id: string; titulo: string; de: (t: ToolStatus) => boolean }> = [
  { id: 'falta', titulo: 'Por instalar', de: (t) => !t.ready && (t.need === 'required' || t.need === 'used') },
  { id: 'listas', titulo: 'Listas', de: (t) => t.ready && t.need !== 'unused' },
  { id: 'opcionales', titulo: 'Opcionales', de: (t) => !t.ready && t.need === 'recommended' },
  { id: 'sobran', titulo: 'No hacen falta en esta entrega', de: (t) => t.need === 'unused' },
];
const PESO = { required: 0, used: 0, recommended: 1, unused: 2 } as const;

function estado(t: ToolStatus): { texto: string; clase: string } {
  if (t.need === 'unused') return { texto: 'No hace falta', clase: 'sin' };
  if (t.ready) return { texto: 'Lista', clase: 'ok' };
  return t.need === 'recommended' ? { texto: 'Sin instalar', clase: 'opcional' } : { texto: 'Falta', clase: 'mal' };
}

function Herramienta({ t }: { t: ToolStatus }) {
  const e = estado(t);
  const falta = !t.ready && t.need !== 'unused';
  return (
    <li class="herramienta">
      <div class="herramienta-cabeza">
        <h3>{t.name}</h3>
        <span class={`herramienta-estado ${e.clase}`}>{e.texto}</span>
      </div>
      <p>{conMarcas(t.purpose)}</p>
      <p class="herramienta-motivo">{conMarcas(t.reason)}</p>
      {t.location && <p class="herramienta-ruta"><code>{t.location}</code>{t.version ? `, versión ${t.version}` : ''}</p>}
      {!t.location && t.ready && t.version && <p class="herramienta-ruta">Versión {t.version}</p>}
      {falta && t.hint && <p class="ayuda">{t.hint}</p>}
      {falta && t.install.map((i) => (
        <div class="orden" key={i.command}>
          <span class="ayuda">{i.where}</span>
          <pre tabIndex={0}>{i.command}</pre>
          <BotonCopiar texto={i.command} etiqueta="Copiar" />
        </div>
      ))}
    </li>
  );
}

export function Herramientas() {
  const r = useContext(HerramientasCtx);
  const [comprobando, setComprobando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  const comprobar = async (): Promise<void> => {
    setComprobando(true);
    setFallo(null);
    try {
      await getTools(true);
      r.recargar();
    } catch (e) {
      setFallo(e instanceof ApiFailure ? e.message : 'No se pudo comprobar. Vuelve a intentarlo.');
    } finally {
      setComprobando(false);
    }
  };

  const faltan = faltanNecesarias(r.datos);
  return (
    <main class="hoja" id="contenido" tabIndex={-1}>
      <div class="hoja-int">
        <ErrorLectura error={fallo ?? r.error} alReintentar={() => void comprobar()} />
        <Encabezado titulo="Herramientas" acciones={<button class="boton sec" type="button" disabled={comprobando} onClick={() => void comprobar()}>{comprobando ? 'Comprobando' : 'Volver a comprobar'}</button>}>
          <p class="explica" aria-live="polite">
            {!r.datos ? (r.error ? '' : 'Comprobando las herramientas de este equipo…') : faltan === 0 ? 'Está todo lo que esta entrega necesita.' : faltan === 1 ? 'Falta una herramienta que esta entrega necesita.' : `Faltan ${faltan} herramientas que esta entrega necesita.`} Nada se instala desde aquí.
          </p>
        </Encabezado>
        {r.datos && GRUPOS.map((g) => {
          const lista = r.datos!.tools.filter(g.de).sort((a, b) => PESO[a.need] - PESO[b.need]);
          if (!lista.length) return null;
          return (
            <section class="grupo" key={g.id} aria-labelledby={`h-${g.id}`}>
              <h2 id={`h-${g.id}`}>{g.titulo}<span class="cuenta">{lista.length}</span></h2>
              <ul class="herramientas">{lista.map((t) => <Herramienta key={t.id} t={t} />)}</ul>
            </section>
          );
        })}
      </div>
    </main>
  );
}
