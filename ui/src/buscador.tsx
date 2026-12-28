import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { DocumentView, FindingView } from '../../src/ui/contract';
import { compilar, lanzar, useEjecucion } from './acciones';
import { getDocument, getFindings } from './api';
import { useDatos } from './datos';
import { sinAceptacion } from './decisiones';
import { Icono, type NombreIcono } from './iconos';
import { SECCIONES } from './Lateral';
import { irA } from './router';
import { tituloPendiente } from './format';

interface Entrada { id: string; icono: NombreIcono; texto: string; detalle: string; ir: () => void }

const llano = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const MAX = 40;
/** Los documentos ya leídos, para que al volver a abrir el buscador esté listo desde la primera tecla. */
let leidos: DocumentView[] = [];

/** Ctrl+K: ir a cualquier pantalla, documento, apartado, pendiente o hallazgo, y lanzar acciones. */
export function Buscador({ alCerrar }: { alCerrar: () => void }) {
  const { state, items, recargar } = useDatos();
  const { ocupado } = useEjecucion();
  const ref = useRef<HTMLDialogElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [q, setQ] = useState('');
  const [marcada, setMarcada] = useState(0);
  const [docs, setDocs] = useState<DocumentView[]>(leidos);
  const [leyendo, setLeyendo] = useState(true);
  const [hallazgos, setHallazgos] = useState<FindingView[]>([]);

  useEffect(() => {
    ref.current?.showModal();
    let vigente = true;
    void Promise.all((state?.folios ?? []).map((f) => getDocument(f.type).then((d) => {
      leidos = [...leidos.filter((x) => x.type !== d.type), d];
      if (vigente) setDocs(leidos);
    }).catch(() => {}))).then(() => vigente && setLeyendo(false));
    getFindings().then((r) => vigente && setHallazgos(r.findings)).catch(() => {});
    return () => {
      vigente = false;
    };
  }, []);

  const entradas = useMemo<Entrada[]>(() => [
    ...SECCIONES.filter((s) => s.vista !== 'acta' || !sinAceptacion(state)).map((s) => ({ id: `v:${s.vista}`, icono: s.icono, texto: s.nombre, detalle: 'Pantalla', ir: () => irA(s.vista) })),
    ...(state?.folios ?? []).map((f) => ({ id: `d:${f.type}`, icono: 'aceptar' as const, texto: f.title, detalle: f.code ?? 'Documento', ir: () => irA('expediente', { doc: f.type }) })),
    ...(ocupado ? [] : [
      { id: 'a:todo', icono: 'compilar' as const, texto: 'Compilar todo', detalle: 'Acción', ir: () => void lanzar(compilar(null), recargar) },
      ...(state?.folios ?? []).map((f) => ({ id: `a:${f.type}`, icono: 'compilar' as const, texto: `Compilar ${f.title}`, detalle: 'Acción', ir: () => void lanzar(compilar(f.type, f.title), recargar) })),
    ]),
    ...hallazgos.map((h) => ({ id: `h:${h.id}`, icono: 'verificar' as const, texto: `${h.id} ${h.title}`, detalle: 'Hallazgo', ir: () => irA('hallazgos', { id: h.id }) })),
    ...items.map((i) => ({ id: `p:${i.id}`, icono: 'resolver' as const, texto: tituloPendiente(i), detalle: 'Por resolver', ir: () => irA('bandeja', { id: i.id }) })),
    ...docs.flatMap((d) => d.outline.map((o) => ({ id: `s:${d.type}:${o.anchor}`, icono: 'derecha' as const, texto: o.text, detalle: d.title, ir: () => irA('expediente', { doc: d.type, a: o.anchor }) }))),
  ], [state, items, docs, hallazgos, ocupado]);

  const palabras = llano(q).split(/\s+/).filter(Boolean);
  const todos = palabras.length ? entradas.filter((e) => palabras.every((p) => llano(`${e.texto} ${e.detalle}`).includes(p))) : entradas.filter((e) => /^[vd]:/.test(e.id));
  const visibles = todos.slice(0, MAX);
  const activa = Math.min(marcada, visibles.length - 1);

  const ir = (e: Entrada | undefined): void => {
    if (!e) return;
    ref.current?.close();
    e.ir();
  };
  const teclas = (ev: KeyboardEvent): void => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const n = visibles.length;
      if (!n) return;
      const sig = (activa + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n;
      setMarcada(sig);
      lista.current?.children[sig]?.scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      ir(visibles[activa]);
    }
  };

  return (
    <dialog ref={ref} class="buscador" aria-label="Buscar en la entrega" onClose={alCerrar} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div class="buscador-caja">
        <label class="buscador-campo">
          <Icono n="buscar" />
          <span class="sr">Buscar</span>
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="busca-lista"
            aria-activedescendant={visibles[activa] ? `busca-${activa}` : undefined}
            autocomplete="off"
            spellcheck={false}
            placeholder="Documento, apartado, pendiente, hallazgo o acción"
            value={q}
            onInput={(e) => { setQ(e.currentTarget.value); setMarcada(0); }}
            onKeyDown={teclas}
          />
        </label>
        <ul id="busca-lista" role="listbox" aria-label="Resultados" ref={lista}>
          {visibles.map((e, i) => (
            <li key={e.id} id={`busca-${i}`} role="option" aria-selected={i === activa} onPointerMove={() => i !== activa && setMarcada(i)} onClick={() => ir(e)}>
              <Icono n={e.icono} /><span class="b-texto">{e.texto}</span><span class="b-detalle">{e.detalle}</span>
            </li>
          ))}
        </ul>
        {visibles.length === 0 && !leyendo && <p class="vacio">Nada coincide con «{q}».</p>}
        {leyendo && q && <p class="buscador-pie" role="status">Buscando dentro de los documentos…</p>}
        {todos.length > MAX && <p class="buscador-pie">Hay {todos.length - MAX} resultados más. Escribe otra palabra para acotar.</p>}
      </div>
    </dialog>
  );
}
