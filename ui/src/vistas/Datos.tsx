import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DataPage, DependencyRow, EndpointRow, LicenseGroup, NotesKind, TableRow } from '../../../src/ui/contract';
import { ApiFailure, getData, patchLicense, patchNotes } from '../api';
import { plural } from '../format';
import { useLista } from '../lista';
import { Panel } from '../panel';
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

/** El título dentro de una frase; las siglas no pasan a minúsculas. */
const enFrase = (t: Tipo): string => (t.kind === 'api' ? t.titulo : t.titulo.toLowerCase());

const textoDe = (kind: NotesKind, f: Fila): string | null => (kind === 'dependencies' ? (f as DependencyRow).purpose : kind === 'schema' ? (f as TableRow).description : (f as EndpointRow).summary);

type Atencion = 'sin-licencia' | 'sin-texto' | null;

/** Por qué la fila pide atención, con los mismos criterios que el filtro del servidor. */
export function atencionDe(kind: NotesKind, f: Fila): Atencion {
  if (kind === 'dependencies') {
    const d = f as DependencyRow;
    // Las de desarrollo no se entregan: `handover check` tampoco las reclama.
    if (d.noassertion && d.scope === 'prod') return 'sin-licencia';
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
        <span class={`c-lic ${d.noassertion && d.scope === 'prod' ? 'aviso-ocre' : ''}`}>{d.noassertion ? 'Licencia por identificar' : d.license ?? 'Sin dato'}</span>
        <span class="c-corta">{d.scope === 'prod' ? 'Producción' : 'Desarrollo'}</span>
        <span class="c-texto">
          {d.purpose ?? (d.direct && d.scope === 'prod' ? <em>Sin propósito</em> : <em class="callado">{d.direct ? 'No hace falta' : 'Viene con otra dependencia'}</em>)}
        </span>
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

interface FormLicenciaProps {
  /** Claves de `licenses` que se escriben (dos cuando un proveedor Maven usa dos formas de nombre). */
  claves: string[];
  id: string;
  boton: string;
  etag: string | null;
  alGuardar: () => void;
  alRecargar: () => void;
}

/** Registra una licencia comprobada y dónde se comprobó. */
function FormLicencia({ claves, id, boton, etag, alGuardar, alRecargar }: FormLicenciaProps) {
  const [licencia, setLicencia] = useState('');
  const [fuente, setFuente] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const guardar = async (ev: Event): Promise<void> => {
    ev.preventDefault();
    setGuardando(true);
    setAviso(null);
    try {
      let actual = etag;
      for (const key of claves) {
        actual = (await patchLicense(actual, { key, license: licencia.trim(), source: fuente.trim() })).etag;
      }
      alGuardar();
    } catch (e) {
      if (e instanceof ApiFailure && e.status === 409) {
        setAviso('notes/dependencies.yaml cambió mientras escribías. No se guardó: vuelve a pulsar el botón.');
        alRecargar();
      } else setAviso(e instanceof ApiFailure ? e.message : 'No se guardó la licencia. Vuelve a intentarlo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form class="editor form-licencia" onSubmit={guardar}>
      <div>
        <label for={`${id}-licencia`}>Licencia</label>
        <input id={`${id}-licencia`} value={licencia} autocomplete="off" onInput={(e) => { setLicencia(e.currentTarget.value); setAviso(null); }} />
      </div>
      <div>
        <label for={`${id}-fuente`}>Dónde lo comprobaste (dirección web)</label>
        <input id={`${id}-fuente`} inputMode="url" value={fuente} autocomplete="off" onInput={(e) => { setFuente(e.currentTarget.value); setAviso(null); }} />
      </div>
      <button class="boton" type="submit" disabled={guardando || !licencia.trim() || !fuente.trim()}>{guardando ? 'Guardando' : boton}</button>
      {aviso && <p class="ayuda aviso-error" role="alert">{aviso}</p>}
    </form>
  );
}

/** Una decisión por proveedor para las licencias que la herramienta no pudo leer. */
function Proveedores({ grupos, etag, alGuardar, alRecargar }: { grupos: LicenseGroup[]; etag: string | null; alGuardar: (g: LicenseGroup) => void; alRecargar: () => void }) {
  return (
    <div class="proveedores">
      <h3>Licencias por identificar</h3>
      <p class="ayuda">No significa que el producto esté mal ni que estos paquetes no tengan licencia: la herramienta no pudo leerla. El agente la busca en la página oficial de cada proveedor como parte del encargo; si ya la conoces, regístrala aquí.</p>
      <ul>
        {grupos.map((g) => (
          <li key={g.vendor}>
            <h4>{g.vendor}</h4>
            <p>{resumenProveedor(g)}</p>
            <details>
              <summary>Ver {g.count === 1 ? 'el paquete' : 'los paquetes'}</summary>
              <ul>{g.packages.map((p) => <li key={p}><code>{p}</code></li>)}</ul>
            </details>
            <FormLicencia claves={g.patterns} id={`lic-${g.vendor}`} boton={g.count === 1 ? 'Guardar' : `Guardar para los ${g.count}`} etag={etag} alGuardar={() => alGuardar(g)} alRecargar={alRecargar} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function resumenProveedor(g: LicenseGroup): string {
  if (g.count === 1) return g.direct ? '1 paquete, que el producto usa directamente.' : '1 paquete, que viene con otra dependencia.';
  if (g.direct === 0) return `${g.count} paquetes; todos vienen con otras dependencias.`;
  if (g.direct === g.count) return `${g.count} paquetes; el producto los usa todos directamente.`;
  return `${g.count} paquetes; el producto usa ${g.direct} directamente y los demás vienen con ellos.`;
}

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

function NotaFila({ tipo, fila, etag, alGuardar, alRecargar, alGuardarLicencia }: EditorProps & { alGuardarLicencia: (nombre: string) => void }) {
  const at = atencionDe(tipo.kind, fila);
  return (
    <div class="detalle">
      <h2>{'name' in fila ? fila.name : (fila as EndpointRow).path}</h2>
      <p class="ref"><code>{tipo.archivo}</code>, clave <code>{fila.key}</code></p>
      {tipo.kind === 'dependencies' && (() => {
        const d = fila as DependencyRow;
        return (
          <>
            <p class="texto-margen">
              <code>{d.name}</code> <code>{d.version}</code>, {d.scope === 'prod' ? 'de producción' : 'de desarrollo'}, {d.direct ? 'directa' : 'transitiva'}{d.ecosystem ? `, ${d.ecosystem}` : ''}.
            </p>
            <p class="texto-margen">Licencia: {d.noassertion ? 'por identificar, la herramienta no pudo leerla' : d.license ?? 'sin dato'}.</p>
            {d.noassertion && (
              <>
                <p class="ayuda">Si la comprobaste en la fuente oficial, regístrala para esta versión. Se guarda en <code>notes/dependencies.yaml</code>, bajo <code>licenses</code>.</p>
                <FormLicencia key={`${d.name}@${d.version}`} claves={[`${d.name}@${d.version}`]} id="lic-fila" boton="Guardar la licencia" etag={etag} alGuardar={() => alGuardarLicencia(d.name)} alRecargar={alRecargar} />
              </>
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
  const sel = useLista(claves, { primera: false });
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
      alGuardarLicencia={licenciaGuardada}
    />
  );
  const licenciaGuardada = (de: string): void => {
    setGuardado(`Guardado: licencia de ${de}. Quedó en notes/dependencies.yaml.`);
    deps.recargar();
  };
  // Cada proveedor cuenta como un pendiente, no sus paquetes uno por uno.
  const grupos = todas ? [] : (deps.datos?.licenseGroups ?? []);
  const total = (kind: NotesKind): number | undefined => {
    const n = recursos[kind].datos?.total;
    return n === undefined ? undefined : n + (kind === 'dependencies' ? grupos.length : 0);
  };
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
        <div class="hoja-int ancha">
          <ErrorLectura error={error} alReintentar={reintentar} />
          <Encabezado titulo="Datos y licencias">
            <p class="explica" aria-live="polite">{cargando ? 'Leyendo la entrega…' : todas ? 'Se muestran todas las filas.' : 'Se muestra lo que necesita atención: licencias por identificar, propósitos y descripciones que faltan.'}</p>
          </Encabezado>

          <nav class="indice-hoja" aria-label="Secciones de esta hoja">
            {TIPOS.map((t) => (
              <button key={t.kind} type="button" class="enlace" onClick={() => irASeccion(`dt-${t.kind}`)}>
                {t.titulo} <span class="cuenta">{total(t.kind) ?? '…'}</span>
              </button>
            ))}
          </nav>

          <div class="filtros">
            <div class="pestanas" role="group" aria-label="Qué filas ver">
              <button type="button" aria-pressed={!todas} onClick={() => filtrar('')}>Necesitan atención</button>
              <button type="button" aria-pressed={todas} onClick={() => filtrar('todas')}>Todas</button>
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
            const proveedores = t.kind === 'dependencies' ? grupos : [];
            return (
              <section class="grupo" key={t.kind} aria-labelledby={`dt-${t.kind}`}>
                <h2 id={`dt-${t.kind}`} tabIndex={-1}>{t.titulo}<span class="cuenta">{total(t.kind) ?? ''}</span></h2>
                {proveedores.length > 0 && <Proveedores grupos={proveedores} etag={r.datos?.notesEtag ?? null} alGuardar={(g) => licenciaGuardada(g.vendor)} alRecargar={r.recargar} />}
                {r.datos && lista.length === 0 ? (
                  proveedores.length > 0 ? null : (
                  <div class="vacio sin-relleno">
                    <p>
                      {q ? `Ninguna fila de ${enFrase(t)} coincide con «${q}». Cambia el texto o quítalo.`
                        : todas ? `No hay filas de ${enFrase(t)}. Se llenan al extraer los datos del repositorio con handover extract.`
                        : `Nada de ${enFrase(t)} necesita atención. Elige «Todas» para ver el resto.`}
                    </p>
                    {!todas && <button class="boton sec" type="button" onClick={() => filtrar('todas')}>Ver todas las filas</button>}
                  </div>
                  )
                ) : (
                  <>
                    <div class="fila-dato cab" aria-hidden="true">
                      <span>{cab[0]}</span><span>{cab[1]}</span><span>{cab[2]}</span><span>{cab[3]}</span>
                    </div>
                    <ul class="filas datos" role="listbox" aria-label={t.titulo} onKeyDown={sel.teclas}>
                      {lista.map((f) => {
                        const id = `${t.prefijo}:${f.key}`;
                        const at = atencionDe(t.kind, f);
                        const elegido = sel.elegido === id;
                        return (
                          <Fragment key={f.key}>
                            <li class={`fila fila-dato ${at ? 'atencion' : ''}`} {...sel.fila(id)}>
                              <Celdas kind={t.kind} f={f} />
                              {at && <span class="sr">{at === 'sin-licencia' ? 'Necesita atención: licencia por identificar' : 'Necesita atención: falta el texto'}</span>}
                            </li>
                            {sel.angosto && elegido && <li role="none" class="detalle-en-fila">{nota(t, f)}</li>}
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
      {!sel.angosto && actual?.f && <Panel id="datos" etiqueta="Detalle de la fila" inicial={400}>{nota(actual.t, actual.f)}</Panel>}
    </>
  );
}
