import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DataPage, DependencyRow, EndpointRow, NotesKind, TableRow } from '../../../src/ui/contract';
import { ApiFailure, getData, patchNotes } from '../api';
import { plural } from '../format';
import { useMargen } from '../margen';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Encabezado, ErrorLectura } from './comunes';

type Fila = DependencyRow | TableRow | EndpointRow;

interface Tipo {
  kind: NotesKind;
  prefijo: string;
  titulo: string;
  campo: 'purpose' | 'description' | 'summary';
  etiquetaCampo: string;
  ayudaCampo: string;
  archivo: string;
}

const TIPOS: Tipo[] = [
  { kind: 'dependencies', prefijo: 'd', titulo: 'Dependencias', campo: 'purpose', etiquetaCampo: 'Propósito', ayudaCampo: 'Para qué usa el producto esta dependencia, en una frase.', archivo: 'notes/dependencies.yaml' },
  { kind: 'schema', prefijo: 's', titulo: 'Esquema', campo: 'description', etiquetaCampo: 'Descripción', ayudaCampo: 'Qué guarda esta tabla y quién la usa.', archivo: 'notes/schema.yaml' },
  { kind: 'api', prefijo: 'a', titulo: 'API', campo: 'summary', etiquetaCampo: 'Resumen', ayudaCampo: 'Qué hace este endpoint, en una frase.', archivo: 'notes/api.yaml' },
];

const textoDe = (kind: NotesKind, f: Fila): string | null => (kind === 'dependencies' ? (f as DependencyRow).purpose : kind === 'schema' ? (f as TableRow).description : (f as EndpointRow).summary);

type Atencion = 'sin-licencia' | 'sin-texto' | null;

/** Por qué la fila pide atención, con los mismos criterios que el filtro del servidor. */
export function atencionDe(kind: NotesKind, f: Fila): Atencion {
  if (kind === 'dependencies') {
    const d = f as DependencyRow;
    if (d.noassertion) return 'sin-licencia';
    return d.scope === 'prod' && d.direct && !d.purpose ? 'sin-texto' : null;
  }
  return textoDe(kind, f) ? null : 'sin-texto';
}

function Celdas({ kind, f }: { kind: NotesKind; f: Fila }) {
  if (kind === 'dependencies') {
    const d = f as DependencyRow;
    return (
      <>
        <span class="c-nombre"><code class="nom" title={d.name}>{d.name}</code><code class="version">{d.version}</code></span>
        <span class={`c-lic ${d.noassertion ? 'mal' : ''}`}>{d.noassertion ? 'Sin licencia' : d.license ?? 'Sin dato'}</span>
        <span class="c-corta">{d.scope === 'prod' ? 'Producción' : 'Desarrollo'}</span>
        <span class="c-texto">{d.purpose ?? <em>Sin propósito</em>}</span>
      </>
    );
  }
  if (kind === 'schema') {
    const t = f as TableRow;
    return (
      <>
        <span class="c-nombre"><code class="nom" title={t.name}>{t.name}</code></span>
        <span class="c-lic">{t.group ?? 'Sin grupo'}</span>
        <span class="c-corta">{plural(t.columns, 'columna', 'columnas')}</span>
        <span class="c-texto">{t.description ?? <em>Sin describir</em>}</span>
      </>
    );
  }
  const e = f as EndpointRow;
  return (
    <>
      <span class="c-nombre"><code class="metodo">{e.method.toUpperCase()}</code><code class="nom" title={e.path}>{e.path}</code></span>
      <span class="c-lic">{e.tag ?? 'Sin etiqueta'}</span>
      <span class="c-corta" aria-hidden="true" />
      <span class="c-texto">{e.summary ?? <em>Sin resumen</em>}</span>
    </>
  );
}

const CABECERA: Record<NotesKind, [string, string, string, string]> = {
  dependencies: ['Paquete', 'Licencia', 'Alcance', 'Propósito'],
  schema: ['Tabla', 'Grupo', 'Columnas', 'Descripción'],
  api: ['Endpoint', 'Etiqueta', '', 'Resumen'],
};

interface EditorProps {
  tipo: Tipo;
  fila: Fila;
  etag: string | null;
  alGuardar: (texto: string) => void;
  alRecargar: () => void;
}

/** Edita el campo de texto de una fila; si el archivo cambió mientras tanto, conserva lo escrito y lo avisa. */
function Editor({ tipo, fila, etag, alGuardar, alRecargar }: EditorProps) {
  const inicial = textoDe(tipo.kind, fila) ?? '';
  const [valor, setValor] = useState(inicial);
  const base = useRef({ texto: inicial, etag });
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'conflicto'; texto: string } | null>(null);

  useEffect(() => {
    const nuevo = textoDe(tipo.kind, fila) ?? '';
    setValor((actual) => {
      if (actual === base.current.texto) {
        base.current = { texto: nuevo, etag };
        return nuevo;
      }
      return actual;
    });
  }, [fila, etag]);

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    setGuardando(true);
    setAviso(null);
    try {
      await patchNotes(tipo.kind, base.current.etag, { key: fila.key, field: tipo.campo, value: valor.trim() || null });
      base.current = { texto: valor.trim(), etag: base.current.etag };
      alGuardar(valor.trim());
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 409) setAviso({ tipo: 'conflicto', texto: `${tipo.archivo} cambió mientras editabas. Lo que escribiste sigue aquí y no se guardó.` });
      else setAviso({ tipo: 'error', texto: e instanceof ApiFailure ? e.message : 'No se guardó el cambio. Vuelve a intentarlo.' });
    } finally {
      setGuardando(false);
    }
  };

  const recargar = (): void => {
    const nuevo = textoDe(tipo.kind, fila) ?? '';
    base.current = { texto: nuevo, etag };
    setValor(nuevo);
    setAviso(null);
    alRecargar();
  };

  const id = `nota-${tipo.prefijo}-${fila.key}`;
  return (
    <form class="editor" onSubmit={guardar}>
      <label for={id}>{tipo.etiquetaCampo}</label>
      <textarea id={id} rows={3} value={valor} onInput={(e) => { setValor((e.target as HTMLTextAreaElement).value); setAviso(null); }} />
      <p class="ayuda">{tipo.ayudaCampo} Se guarda en <code>{tipo.archivo}</code>.</p>
      <button class="boton" type="submit" disabled={guardando || valor === base.current.texto}>{guardando ? 'Guardando' : 'Guardar'}</button>
      {aviso && (
        <div class="ayuda aviso-error" role="alert">
          <p>{aviso.texto}</p>
          {aviso.tipo === 'conflicto' && <button class="enlace" type="button" onClick={recargar}>Cargar la versión actual y descartar mis cambios</button>}
        </div>
      )}
    </form>
  );
}

function NotaFila({ tipo, fila, etag, alGuardar, alRecargar }: EditorProps) {
  const at = atencionDe(tipo.kind, fila);
  return (
    <div class="nota-int">
      <p class="ref"><code>{tipo.archivo}</code>, clave <code>{fila.key}</code></p>
      {tipo.kind === 'dependencies' && (() => {
        const d = fila as DependencyRow;
        return (
          <>
            <p class="texto-margen">
              <code>{d.name}</code> <code>{d.version}</code>, {d.scope === 'prod' ? 'de producción' : 'de desarrollo'}, {d.direct ? 'directa' : 'transitiva'}{d.ecosystem ? `, ${d.ecosystem}` : ''}.
            </p>
            <p class={`texto-margen ${d.noassertion ? 'mal' : ''}`}>Licencia: {d.noassertion ? 'no se pudo leer (NOASSERTION)' : d.license ?? 'sin dato'}.</p>
            {d.noassertion && (
              <p class="ayuda">
                Regístrala a mano en <code>notes/dependencies.yaml</code>, bajo <code>licenses</code>, con la clave <code>{d.name}@{d.version}</code> y el identificador SPDX como valor, por ejemplo <code>MIT</code>.
              </p>
            )}
          </>
        );
      })()}
      {tipo.kind === 'schema' && <p class="texto-margen"><code>{(fila as TableRow).name}</code>{(fila as TableRow).group ? `, grupo ${(fila as TableRow).group}` : ''}, {plural((fila as TableRow).columns, 'columna', 'columnas')}.</p>}
      {tipo.kind === 'api' && <p class="texto-margen"><code>{(fila as EndpointRow).method.toUpperCase()}</code> <code>{(fila as EndpointRow).path}</code>{(fila as EndpointRow).tag ? `, etiqueta ${(fila as EndpointRow).tag}` : ''}.</p>}
      {at === 'sin-texto' && <p class="ayuda aviso-ocre">Falta el texto de esta fila. Escríbelo abajo.</p>}
      <Editor key={`${tipo.kind}:${fila.key}`} tipo={tipo} fila={fila} etag={etag} alGuardar={alGuardar} alRecargar={alRecargar} />
    </div>
  );
}

function Paginador({ pagina, alCambiar }: { pagina: DataPage<Fila>; alCambiar: (n: number) => void }) {
  const paginas = Math.max(1, Math.ceil(pagina.total / pagina.pageSize));
  if (paginas <= 1) return null;
  return (
    <nav class="paginador" aria-label="Páginas">
      <button class="boton sec" type="button" disabled={pagina.page <= 1} onClick={() => alCambiar(pagina.page - 1)}>Página anterior</button>
      <span class="cuantos">Página {pagina.page} de {paginas}</span>
      <button class="boton sec" type="button" disabled={pagina.page >= paginas} onClick={() => alCambiar(pagina.page + 1)}>Página siguiente</button>
    </nav>
  );
}

export function Datos() {
  const { params } = useRuta();
  const todas = params.get('ver') === 'todas';
  const q = params.get('q') ?? '';
  const [buscar, setBuscar] = useState(q);
  const [paginas, setPaginas] = useState<Record<NotesKind, number>>({ dependencies: 1, schema: 1, api: 1 });
  const [guardado, setGuardado] = useState<string | null>(null);

  const filtro = (kind: NotesKind) => ({ q, attention: !todas, page: paginas[kind] });
  const deps = useRecurso(() => getData('dependencies', filtro('dependencies')), ['data'], [q, todas, paginas.dependencies]);
  const esquema = useRecurso(() => getData('schema', filtro('schema')), ['data'], [q, todas, paginas.schema]);
  const api = useRecurso(() => getData('api', filtro('api')), ['data'], [q, todas, paginas.api]);
  const recursos = { dependencies: deps, schema: esquema, api } as const;

  // El texto de búsqueda llega a la dirección tras una pausa, para no pedir datos con cada letra.
  useEffect(() => {
    const t = setTimeout(() => {
      if (buscar !== q) {
        setPaginas({ dependencies: 1, schema: 1, api: 1 });
        irA('datos', { ver: todas ? 'todas' : '', q: buscar }, true);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [buscar]);

  const filas = (t: Tipo): Fila[] => (recursos[t.kind].datos?.rows ?? []) as Fila[];
  const claves = TIPOS.flatMap((t) => filas(t).map((f) => `${t.prefijo}:${f.key}`));
  const sel = useMargen(claves);
  const cargando = TIPOS.some((t) => recursos[t.kind].cargando && !recursos[t.kind].datos);
  const error = deps.error ?? esquema.error ?? api.error;

  const actual = TIPOS.map((t) => ({ t, f: filas(t).find((f) => `${t.prefijo}:${f.key}` === sel.elegido) })).find((x) => x.f);
  const nota = (t: Tipo, f: Fila) => (
    <NotaFila
      tipo={t}
      fila={f}
      etag={recursos[t.kind].datos?.notesEtag ?? null}
      alGuardar={() => {
        setGuardado(`Guardado: ${tipo(t)} de ${'name' in f ? f.name : (f as EndpointRow).path}. Quedó en ${t.archivo}.`);
        recursos[t.kind].recargar();
      }}
      alRecargar={recursos[t.kind].recargar}
    />
  );
  const tipo = (t: Tipo): string => t.etiquetaCampo.toLowerCase();

  const filtrar = (ver: string): void => {
    setPaginas({ dependencies: 1, schema: 1, api: 1 });
    irA('datos', { ver, q }, true);
  };
  const reintentar = (): void => TIPOS.forEach((t) => recursos[t.kind].recargar());
  const irASeccion = (id: string): void => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };

  return (
    <>
      <main class="hoja" id="contenido" tabIndex={-1} ref={sel.hojaRef}>
        <div class="hoja-int hoja-ancha">
          <ErrorLectura error={error} alReintentar={reintentar} />
          <Encabezado titulo="Datos y licencias">
            <p class="anclaje" aria-live="polite">{cargando ? 'Leyendo el expediente…' : todas ? 'Se muestran todas las filas.' : 'Se muestran las filas que necesitan atención: sin licencia, sin propósito, sin describir.'}</p>
          </Encabezado>

          <nav class="indice-hoja" aria-label="Secciones de esta hoja">
            {TIPOS.map((t) => (
              <button key={t.kind} type="button" class="enlace" onClick={() => irASeccion(`dt-${t.kind}`)}>
                {t.titulo} <span class="cuenta-chip">{recursos[t.kind].datos?.total ?? '…'}</span>
              </button>
            ))}
          </nav>

          <div class="filtros">
            <div class="grupo-filtro" role="group" aria-label="Qué filas ver">
              <button type="button" class="chip" aria-pressed={!todas} onClick={() => filtrar('')}>Necesitan atención</button>
              <button type="button" class="chip" aria-pressed={todas} onClick={() => filtrar('todas')}>Todas</button>
            </div>
            <div class="campo-filtro">
              <label for="f-buscar">Buscar por nombre</label>
              <input id="f-buscar" type="search" value={buscar} autocomplete="off" onInput={(e) => setBuscar((e.target as HTMLInputElement).value)} />
            </div>
          </div>
          {guardado && (
            <div class="resultado ok" role="status">
              <span>{guardado}</span>
              <button class="enlace" type="button" onClick={() => setGuardado(null)}>Cerrar aviso</button>
            </div>
          )}

          {TIPOS.map((t) => {
            const r = recursos[t.kind];
            const lista = filas(t);
            const cab = CABECERA[t.kind];
            return (
              <section class="grupo" key={t.kind} aria-labelledby={`dt-${t.kind}`}>
                <h2 id={`dt-${t.kind}`} tabIndex={-1}>{t.titulo}<span class="n-grupo">{r.datos?.total ?? ''}</span></h2>
                {r.datos && lista.length === 0 ? (
                  <div class="vacio sin-relleno">
                    <p>
                      {q ? `Ninguna fila de ${t.titulo.toLowerCase()} coincide con «${q}». Cambia el texto o quítalo.`
                        : todas ? `No hay filas de ${t.titulo.toLowerCase()}. Se llenan al extraer los datos del repositorio con handover extract.`
                        : `Nada de ${t.titulo.toLowerCase()} necesita atención. Elige «Todas» para ver el resto.`}
                    </p>
                    {!todas && <button class="boton sec" type="button" onClick={() => filtrar('todas')}>Ver todas las filas</button>}
                  </div>
                ) : (
                  <>
                    <div class="fila-dato cab" aria-hidden="true">
                      <span />
                      <span>{cab[0]}</span><span>{cab[1]}</span><span>{cab[2]}</span><span>{cab[3]}</span>
                    </div>
                    <ul class="filas datos" role="listbox" aria-label={t.titulo} onKeyDown={sel.teclas}>
                      {lista.map((f) => {
                        const id = `${t.prefijo}:${f.key}`;
                        const at = atencionDe(t.kind, f);
                        const elegido = sel.elegido === id;
                        return (
                          <Fragment key={f.key}>
                            <li class={`fila fila-dato ${at === 'sin-licencia' ? 'grav-blocker' : at ? 'grav-medium' : 'grav-ok'}`} role="option" aria-selected={elegido} tabIndex={elegido ? 0 : -1} data-id={id} onClick={() => sel.elegir(id)} onFocus={() => sel.elegir(id)}>
                              <Celdas kind={t.kind} f={f} />
                              {at && <span class="sr">{at === 'sin-licencia' ? 'Necesita atención: sin licencia' : 'Necesita atención: falta el texto'}</span>}
                            </li>
                            {sel.angosto && elegido && <li role="none" class="nota-en-fila">{nota(t, f)}</li>}
                          </Fragment>
                        );
                      })}
                    </ul>
                    {r.datos && <Paginador pagina={r.datos as DataPage<Fila>} alCambiar={(n) => setPaginas((p) => ({ ...p, [t.kind]: n }))} />}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </main>
      <aside class="margen" aria-label="Anotación al margen" ref={sel.margenRef}>
        {!sel.angosto && (actual?.f ? <div class="nota" style={{ top: `${sel.top}px` }}>{nota(actual.t, actual.f)}</div> : !cargando && <p class="margen-vacio">Elige una fila para ver su detalle y escribir su propósito, descripción o resumen.</p>)}
      </aside>
    </>
  );
}
