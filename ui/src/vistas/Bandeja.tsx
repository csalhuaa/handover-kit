import { Fragment } from 'preact';
import { useDatos } from '../datos';
import { Fila, Nota, useSeleccion } from '../pendientes';
import { irA, useRuta } from '../router';
import type { Owner } from '../../../src/ui/contract';

const SIN_DOC = '_sin';

export function Bandeja() {
  const { state, items, error, cargando, recargar } = useDatos();
  const { params } = useRuta();
  const dueno = (params.get('owner') ?? '') as Owner | '';
  const doc = params.get('doc') ?? '';

  const filtrar = (owner: string, documento: string): void => irA('bandeja', { owner, doc: documento }, true);

  const filtrados = items.filter((i) => (!dueno || i.owner === dueno) && (!doc || (doc === SIN_DOC ? i.document === null : i.document === doc)));
  const sel = useSeleccion(filtrados);
  const cuenta = (o: Owner | ''): number => items.filter((i) => (!o || i.owner === o) && (!doc || (doc === SIN_DOC ? i.document === null : i.document === doc))).length;
  const documentos = state?.folios ?? [];
  const haySinDoc = items.some((i) => i.document === null);
  const duenos: Array<{ id: Owner | ''; nombre: string }> = [
    { id: '', nombre: 'Todos' },
    { id: 'human', nombre: 'Te tocan a ti' },
    { id: 'agent', nombre: 'Del agente' },
    { id: 'kit', nombre: 'Del kit' },
  ];

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int">
          {error && (
            <div class="error" role="alert">
              <p>{error}</p>
              <button class="boton sec" type="button" onClick={recargar}>Reintentar</button>
            </div>
          )}
          <p class="producto">{state ? `${state.product.name} v${state.product.version}` : ' '}</p>
          <h1>Bandeja</h1>
          <p class="anclaje" aria-live="polite">{cargando && !state ? 'Leyendo el expediente…' : `Mostrando ${filtrados.length} de ${items.length} pendientes`}</p>

          <div class="filtros">
            <div class="grupo-filtro" role="group" aria-label="Responsable">
              {duenos.map((d) => (
                <button key={d.id} type="button" class="chip" aria-pressed={dueno === d.id} onClick={() => filtrar(d.id, doc)}>
                  {d.nombre} <span class="cuenta-chip">{cuenta(d.id)}</span>
                </button>
              ))}
            </div>
            <div class="campo-filtro">
              <label for="f-doc">Documento</label>
              <select id="f-doc" value={doc} onChange={(e) => filtrar(dueno, (e.target as HTMLSelectElement).value)}>
                <option value="">Todos los documentos</option>
                {documentos.map((f) => <option key={f.type} value={f.type}>{f.title}</option>)}
                {haySinDoc && <option value={SIN_DOC}>Del paquete, sin documento</option>}
              </select>
            </div>
          </div>

          {filtrados.length === 0 && !cargando ? (
            <div class="vacio">
              <p>{items.length === 0 ? 'No hay pendientes. Cuando el kit o el agente encuentren algo, aparecerá aquí.' : 'Ningún pendiente coincide con estos filtros. Quita un filtro para ver el resto.'}</p>
              {items.length > 0 && <button class="boton sec" type="button" onClick={() => filtrar('', '')}>Quitar los filtros</button>}
            </div>
          ) : (
            <ul class="filas" role="listbox" aria-label="Pendientes" onKeyDown={sel.teclas}>
              {filtrados.map((it) => (
                <Fragment key={it.id}>
                  <Fila item={it} elegido={sel.elegido === it.id} alElegir={sel.elegir} dueno />
                  {sel.angosto && sel.actual?.id === it.id && <li role="none" class="nota-en-fila"><Nota item={it} /></li>}
                </Fragment>
              ))}
            </ul>
          )}
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen" ref={sel.margenRef}>
        {!sel.angosto && (
          sel.actual
            ? <div class="nota" style={{ top: `${sel.top}px` }}><Nota key={sel.actual.id} item={sel.actual} /></div>
            : <p class="margen-vacio">Elige un pendiente para ver de dónde sale y cómo resolverlo.</p>
        )}
      </aside>
    </>
  );
}

