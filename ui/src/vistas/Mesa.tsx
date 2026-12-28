import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { FolioInfo, InboxItem, StateResponse } from '../../../src/ui/contract';
import { compilar, lanzar, useEjecucion } from '../acciones';
import { TarjetaActividad } from '../actividad';
import { ApiFailure, descarga, getAcceptance, getSetup, patchPlan } from '../api';
import { Imagenes } from '../imagenes';
import { banderasDeTapa, NOMBRE_BANDERA, type BanderaTapa } from '../banderas';
import { BotonAccion } from '../consola';
import { useDatos } from '../datos';
import { nombreParte, porDecidir, sinAceptacion } from '../decisiones';
import { PLAN_PARTS, type PlanPart } from '../../../src/plan';
import { Encargo, sinAplicar, trabajoAgente } from '../encargo';
import { ESTADO_DOC, situacion } from '../folios';
import { enlaceAlDato } from '../entrega';
import { corto, fechaBuild, hace, plural } from '../format';
import { CampoNota } from '../globo';
import { FichaHallazgo } from '../hallazgo';
import { DejarFuera, FueraDeLaEntrega } from '../inclusion';
import { Icono } from '../iconos';
import { Tapa } from '../pdf';
import { RAPIDAS, responder } from '../pendientes';
import { useRecurso } from '../recurso';
import { irA } from '../router';
import { cuentaTuya } from '../tuyo';
import { conMarcas, ErrorLectura } from './comunes';

/** El número y su sustantivo no se separan al cortar la línea. */
const unido = (texto: string): string => texto.replace(' ', '\u00a0');

export function veredicto(s: StateResponse['seal'], folios: FolioInfo[] = [], interna = false): string {
  const faltan = folios.filter((f) => f.content === 'template').length;
  if (folios.length > 0 && faltan === folios.length) return 'El paquete está creado. Falta escribirlo';
  if (faltan > 0) return `Falta escribir ${unido(plural(faltan, 'documento', 'documentos'))}`;
  if (s.readyToSign) return interna ? 'Lista para entregar' : 'Lista para firmar';
  if (s.state === 'blocked') return `${unido(plural(s.blocking, 'error impide', 'errores impiden'))} entregar`;
  if (s.blocking > 0) return `${unido(plural(s.blocking, 'punto', 'puntos'))} por cerrar antes de ${interna ? 'entregar' : 'firmar'}`;
  if (s.warnings > 0) return `Se puede entregar, con ${unido(plural(s.warnings, 'aviso', 'avisos'))}`;
  return 'Todo en orden para entregar';
}

/** Un `<Nombre de…>` que la plantilla del manifiesto deja por llenar. */
const hueco = (t: string): boolean => /^<.*>$/.test(t.trim());

interface Paso { id: string; nombre: string; hecho: boolean; dato: string; cuerpo: ComponentChildren }

/** El camino de la entrega: qué está hecho, qué sigue y con qué botón. */
function Camino({ pasos, primero }: { pasos: Paso[]; primero?: string }) {
  const sigue = pasos.find((p) => p.id === primero && !p.hecho) ?? pasos.find((p) => !p.hecho) ?? pasos[pasos.length - 1];
  const [visto, setVisto] = useState<string | null>(null);
  const abierto = pasos.find((p) => p.id === visto) ?? sigue;
  return (
    <section class="camino" aria-label="Camino de la entrega">
      <ol>
        {pasos.map((p) => (
          <li key={p.id} class={p.hecho ? 'hecho' : p === sigue ? 'sigue' : ''}>
            <button type="button" aria-expanded={p === abierto} aria-controls="camino-detalle" onClick={() => setVisto(p.id)}>
              <span class="camino-marca" aria-hidden="true">{p.hecho && <Icono n="visto" t={12} />}</span>
              <span class="camino-nombre">{p.nombre}<span class="sr">{p.hecho ? ', hecho' : p === sigue ? ', es lo que sigue' : ', pendiente'}</span></span>
              <span class="camino-dato">{p.dato}</span>
            </button>
          </li>
        ))}
      </ol>
      <div id="camino-detalle" class="camino-detalle">{abierto.cuerpo}</div>
    </section>
  );
}

/** Lo primero es decidir lo que frena al agente; luego los datos, las preguntas y lo que corrige la persona. */
const turno = (i: InboxItem): number => (i.decision === 'person' ? 4 : i.finding ? 0 : i.rule === 'high-findings' ? 0.2 : i.rule === 'delivery-plan' ? 0.5 : i.rule === 'delivery-data' ? 1 : i.line ? 2 : 3);

/** Lo siguiente que depende de la persona, que se contesta sin salir de la portada. */
function Pregunta({ items: todos, folios }: { items: InboxItem[]; folios: FolioInfo[] }) {
  const items = [...todos].sort((a, b) => turno(a) - turno(b));
  const { state, respondido, recargar, hallazgos } = useDatos();
  const [salto, setSalto] = useState(0);
  const [seguidas, setSeguidas] = useState(0);
  const item = items[salto % items.length];
  const folio = folios.find((f) => f.type === item.document);
  const hallazgo = item.finding ? hallazgos?.findings.find((f) => f.id === item.finding) : undefined;
  const enviar = async (texto: string): Promise<string | null> => {
    const fallo = await responder(item, item.title, texto, item.id, (n) => {
      // Antes de marcarlo: la pregunta siguiente debe montarse sabiendo que toma el foco.
      setSeguidas(seguidas + 1);
      respondido(item.id, n);
    });
    if (!fallo) recargar();
    return fallo;
  };
  const otras = (
    <>
      {items.length > 1 && <button class="boton plano" type="button" onClick={() => setSalto(salto + 1)}>Saltar esta</button>}
      <button class="boton plano" type="button" onClick={() => irA('bandeja', { owner: 'human' })}>Ver todas en lista</button>
    </>
  );
  if (hallazgo) {
    return (
      <div class="pregunta">
        <FichaHallazgo key={hallazgo.id} f={hallazgo} etag={hallazgos?.etag ?? null} alGuardar={recargar} alRecargar={recargar} editor={false} />
        <div class="fila-botones">{otras}</div>
      </div>
    );
  }
  if (item.rule === 'high-findings') {
    return (
      <div class="pregunta">
        <h2>{item.title}</h2>
        <p>{item.detail}</p>
        <div class="fila-botones"><button class="boton" type="button" onClick={() => irA('hallazgos', { filtro: 'graves' })}>Decidirlos uno tras otro</button>{otras}</div>
      </div>
    );
  }
  if (item.rule === 'agreement-pending') {
    return (
      <div class="pregunta">
        <h2>{item.title}</h2>
        <p>{item.detail}</p>
        <div class="fila-botones"><button class="boton" type="button" onClick={() => irA('hallazgos')}>Ir a Hallazgos</button>{otras}</div>
      </div>
    );
  }
  if (item.rule === 'delivery-plan') {
    return (
      <div class="pregunta">
        <h2>{item.title}</h2>
        <p>{item.detail}. Los documentos las imprimen como preguntas hasta que las decidas.</p>
        <div class="fila-botones"><button class="boton" type="button" onClick={() => irA('decisiones')}>Ir a Decisiones</button>{otras}</div>
      </div>
    );
  }
  if (item.rule === 'delivery-data') {
    return (
      <div class="pregunta">
        <h2>{item.title}</h2>
        <p>{item.occurrences === 1 ? 'Falta 1 dato' : `Faltan ${item.occurrences} datos`}: {state?.internal ? 'el producto, quién entrega y la fecha' : 'cliente, quién aprueba, quién entrega y fechas'}. Se completan en un solo formulario y puedes guardarlo a medias.</p>
        <div class="fila-botones"><button class="boton" type="button" onClick={() => irA('ficha')}>Completar los datos</button>{otras}</div>
      </div>
    );
  }
  return (
    <div class="pregunta">
      <h2>{conMarcas(item.title)}</h2>
      {folio && item.file && item.line && <p><a href={`#/expediente?doc=${folio.type}&en=${encodeURIComponent(`${item.file}:${item.line}`)}`}>Verlo en {folio.title}</a></p>}
      {item.plan && <p><button class="boton" type="button" onClick={() => irA('decisiones', { parte: item.plan!.part })}>Responder en Decisiones</button></p>}
      <CampoNota key={item.id} etiqueta="Escribe el dato que falta" boton="Guardar y seguir" enviar={enviar} enfocar={seguidas > 0} rapidas={item.rule === 'open-question' ? RAPIDAS.filter((r) => !state?.internal || !r.includes('cliente')) : []} ayuda={otras} />
    </div>
  );
}

function Documento({ f, ahora, banderas }: { f: FolioInfo; ahora: Date; banderas: BanderaTapa[] }) {
  const s = situacion(f);
  const abrir = (vista?: string) => (e: MouseEvent): void => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    irA('expediente', { doc: f.type, ...(vista ? { ver: vista } : {}) });
  };
  return (
    <li class="documento-ficha">
      <div class="tapa-marco">
      <a class="tapa" href={`#/expediente?doc=${f.type}`} onClick={abrir()} aria-label={`Abrir ${f.title}`} tabIndex={-1}>
        <span class="tapa-blanca" aria-hidden="true"><span>{f.title}</span><small>{f.content === 'template' ? 'Sin escribir' : f.build === 'missing' ? 'Sin compilar' : ''}</small></span>
        {f.pdfUrl && <Tapa url={f.pdfUrl} version={f.lastBuildAt} />}
      </a>
      {/* Atajo visual: lo mismo se recorre con el teclado dentro del documento. */}
      {banderas.map((b) => (
        <a
          key={b.ranura}
          class={`banderita-tapa b-${b.tipo}`}
          style={{ top: `${3 + b.ranura * 93}%` }}
          href={`#/expediente?doc=${f.type}&en=${encodeURIComponent(b.en)}`}
          title={`${NOMBRE_BANDERA[b.tipo]}: ${b.texto}${b.cuantas > 1 ? ` (y ${b.cuantas - 1} más cerca)` : ''}`}
          aria-hidden="true"
          tabIndex={-1}
        />
      ))}
      </div>
      <div class="ficha-texto">
        <h3><a href={`#/expediente?doc=${f.type}`} onClick={abrir()}>{f.title}</a></h3>
        <p class="ficha-meta">{f.code ? `${f.code}, ` : ''}{ESTADO_DOC[f.status]}</p>
        <p class={`ficha-estado t-${s.marca}`}><span class={`punto p-${s.marca}`} aria-hidden="true" />{s.falta ? <span>{s.largo.split(s.falta.texto)[0]}<a href={enlaceAlDato(s.falta.campo)}>{s.falta.texto}</a>{s.largo.split(s.falta.texto)[1]}</span> : s.largo}</p>
        {f.build !== 'missing' && <p class="ficha-meta">Compilado: {fechaBuild(f.lastBuildAt, ahora).toLowerCase()}</p>}
      </div>
      <div class="ficha-acciones">
        {f.build !== 'fresh' && f.content !== 'template' && <BotonAccion accion={compilar(f.type, f.title)} texto="Compilar" />}
        {f.pdfUrl && <a class="boton plano" href={descarga(f.pdfUrl)} download aria-label={`Descargar ${f.title} en PDF`}><Icono n="bajar" />PDF</a>}
        {f.docxUrl && <a class="boton plano" href={descarga(f.docxUrl)} download aria-label={`Descargar ${f.title} en Word`}><Icono n="bajar" />Word</a>}
        <Imagenes imagenes={f.images} />
        <DejarFuera tipo={f.type} titulo={f.title} escrito={f.content !== 'template'} />
      </div>
    </li>
  );
}

/** Agrega al paquete uno de los documentos del catálogo. */
function Agregar() {
  const { recargar, documentos, incluir } = useDatos();
  const { ocupado } = useEjecucion();
  const setup = useRecurso(getSetup, ['state']);
  const ref = useRef<HTMLDetailsElement>(null);
  const fuera = new Set(documentos?.documents.filter((d) => !d.included).map((d) => d.type));
  const libres = setup.datos?.documents.filter((d) => !d.exists || fuera.has(d.type)) ?? [];
  if (libres.length === 0) return null;
  return (
    <details class="menu" ref={ref} onKeyDown={(e) => { if (e.key === 'Escape' && ref.current) ref.current.open = false; }}>
      <summary class="boton sec"><Icono n="mas" />Agregar documento</summary>
      <ul>
        {libres.map((d) => (
          <li key={d.type}>
            <button type="button" disabled={ocupado} onClick={() => {
              if (ref.current) ref.current.open = false;
              if (fuera.has(d.type)) return void incluir(d.type, true);
              void lanzar({ name: 'new', args: [d.type], label: `Agregar ${d.title}` }, () => { recargar(); setup.recargar(); });
            }}>{fuera.has(d.type) ? `Volver a incluir ${d.title}` : d.title}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}

const LEYENDA = { falta: 'Lo respondes tú', aviso: 'Lo corrige el agente', nota: 'Tus notas' };

function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return ahora;
}

export function Mesa() {
  const datos = useDatos();
  const { state, items, notas, error, cargando, recargar, trabajando } = datos;
  const ahora = useAhora();
  const actas = useRecurso(getAcceptance, ['acceptance']);
  /** Las decisiones que «Seguir sin decidir» dejó en «Todavía no lo sé», para poder deshacerlo. */
  const [saltadas, setSaltadas] = useState<PlanPart[]>([]);
  const [saltando, setSaltando] = useState<{ ocupado: boolean; error: string | null }>({ ocupado: false, error: null });
  /** Escribe la misma respuesta en varias partes, una tras otra: cada guardado devuelve la versión siguiente. */
  const marcar = async (partes: PlanPart[], value: 'unknown' | null): Promise<void> => {
    if (!datos.plan || saltando.ocupado) return;
    setSaltando({ ocupado: true, error: null });
    let etag = datos.plan.etag;
    const hechas: PlanPart[] = [];
    let error: string | null = null;
    try {
      for (const part of partes) {
        etag = (await patchPlan(etag, { part, value })).cuerpo.etag;
        hechas.push(part);
      }
    } catch (e) {
      error = `${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} Se guardaron ${hechas.length} de ${partes.length}.`;
    }
    setSaltadas(value === null ? partes.filter((p) => !hechas.includes(p)) : hechas);
    setSaltando({ ocupado: false, error });
    recargar();
  };

  const tapas = new Map((state?.folios ?? []).map((f) => [f.type, banderasDeTapa(f, items, notas)]));
  const leyenda = (['falta', 'aviso', 'nota'] as const).filter((t) => [...tapas.values()].some((l) => l.some((b) => b.tipo === t)));
  const commit = state?.seal.deliveredCommit;
  const fijado = commit && !hueco(commit) ? commit : null;
  const tuyo = cuentaTuya(items);
  // El titular y el paso abierto dicen lo mismo: sin decisiones pendientes, primero va escribir.
  const sinEscribir = state?.folios.filter((f) => f.content === 'template').length ?? 0;
  const teToca = !trabajando && tuyo.total > 0 && (sinEscribir === 0 || tuyo.decisiones > 0);
  // El titular y el paso abierto dicen lo mismo: sin nada escrito, lo primero es decidir.
  const porRevisar = !!datos.plan && !!state && state.folios.length > 0 && sinEscribir === state.folios.length && Object.values(datos.plan.parts).some((p) => p.state === 'pending');
  const faltanDatos = items.some((i) => i.rule === 'delivery-data' && !i.reviewId);

  const pasos = (s: StateResponse): Paso[] => {
    const { sinEscribir, abiertas, pendientes, aprobados } = trabajoAgente(datos);
    const total = s.folios.length;
    const tuyos = items.filter((i) => i.owner === 'human' && !i.reviewId);
    const cuenta = cuentaTuya(items);
    const alDia = s.folios.filter((f) => f.build === 'fresh').length;
    const t = actas.datos?.available ? actas.datos.totals : null;
    const mudas = pendientes.filter((i) => i.rule === 'unresolved-marker' && !i.reviewId).length;
    const paraAgente = pendientes.length + abiertas.length + aprobados.length;
    const plan = datos.plan;
    const sinResponder = plan ? Object.values(plan.parts).filter((p) => p.state === 'pending').length : 0;
    const abiertasPlan = porDecidir(plan);
    const interna = !!s.internal;
    const conAceptacion = !sinAceptacion(s);
    const queDecidir = interna ? 'dónde se usará el sistema, qué cuentas necesita y quién da soporte' : 'dónde usará el cliente el sistema, qué recibe y qué soporte tendrá';
    const lista: Paso[] = [
      {
        id: 'decidir', nombre: 'Decidir', hecho: !!plan && sinResponder === 0, dato: !plan ? 'Leyendo…' : sinResponder ? `${sinResponder} sin responder` : abiertasPlan.length ? `${abiertasPlan.length} sin cerrar` : 'Todo decidido',
        cuerpo: (
          <>
            <p>{sinResponder && sinEscribir.length < total ? 'Ya hay documentos escritos: estas respuestas los completan. Di ' + queDecidir + '; lo que no sepas puede quedar como «Todavía no lo sé».' : sinResponder ? 'Antes de escribir, di ' + queDecidir + '. Lo que no sepas puede quedar como «Todavía no lo sé».' : abiertasPlan.length ? `Quedan sin cerrar: ${abiertasPlan.map((p) => nombreParte(p, interna).toLowerCase()).join(', ')}. Los documentos que las usan llevarán la pregunta.` : 'Las decisiones de la entrega están tomadas. Puedes cambiarlas cuando haga falta.'}</p>
            <div class="fila-botones">
              <button class={sinResponder ? 'boton' : 'boton sec'} type="button" onClick={() => irA('decisiones')}>{sinResponder ? 'Tomar las decisiones' : 'Ver o cambiar las decisiones'}</button>
              {plan && sinResponder > 0 && (
                <button class="boton sec" type="button" disabled={saltando.ocupado} onClick={() => void marcar(PLAN_PARTS.filter((p) => plan.parts[p].state === 'pending'), 'unknown')}>Seguir sin decidir</button>
              )}
            </div>
            {sinResponder > 0 && <p class="ayuda">«Seguir sin decidir» anota «Todavía no lo sé» en lo que falta: los documentos lo imprimirán como preguntas y no se podrán dar por finales hasta responderlas. Se puede deshacer.</p>}
          </>
        ),
      },
      {
        id: 'escribir', nombre: 'Escribir', hecho: total > 0 && sinEscribir.length === 0, dato: `${total - sinEscribir.length} de ${total} documentos`,
        cuerpo: total === 0 ? <p>El paquete no tiene documentos. Agrega el primero más abajo.</p>
          : sinEscribir.length ? <><p>El agente escribe los documentos leyendo el código. {sinEscribir.length === 1 ? 'Falta uno' : `Faltan ${sinEscribir.length}`}: {sinEscribir.map((f) => f.title.toLowerCase()).join(', ')}.</p><Encargo /></>
          : <p>Todos los documentos tienen contenido propio. Ábrelos abajo para leerlos y comentarlos.</p>,
      },
      {
        id: 'responder', nombre: 'Responder', hecho: tuyos.length === 0 && mudas === 0 && sinEscribir.length === 0, dato: tuyos.length ? cuenta.lista : mudas ? 'Faltan las preguntas' : sinEscribir.length ? 'Después de escribir' : 'Nada pendiente',
        cuerpo: tuyos.length ? <Pregunta items={tuyos} folios={s.folios} />
          : mudas ? <><p>{mudas === 1 ? 'Falta un dato' : `Faltan ${mudas} datos`} en los documentos, pero el agente no explicó cuáles. Con este encargo resuelve lo que está en el código y te deja aquí preguntas concretas.</p><Encargo /></>
          : sinEscribir.length ? <p>Al escribir, el agente te deja preguntas sobre lo que no está en el código. Aparecerán aquí.</p>
          : <p>Respondiste todo lo que dependía de ti.</p>,
      },
      {
        id: 'corregir', nombre: 'Corregir', hecho: paraAgente === 0, dato: paraAgente ? `${paraAgente} para el agente` : 'Nada pendiente',
        cuerpo: paraAgente ? <><p>{[aprobados.length ? plural(aprobados.length, 'hallazgo que aprobaste corregir', 'hallazgos que aprobaste corregir') : '', abiertas.length ? plural(abiertas.length, 'nota tuya por aplicar', 'notas tuyas por aplicar') : '', pendientes.length ? plural(pendientes.length, 'corrección que marcó la revisión', 'correcciones que marcó la revisión') : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1')}.</p><Encargo /></>
          : <p>El agente no tiene nada pendiente.</p>,
      },
      {
        id: 'compilar', nombre: 'Compilar', hecho: total > 0 && alDia === total, dato: `${alDia} de ${total} actualizados`,
        cuerpo: alDia < total ? <><p>Compilar genera el Word y el PDF de cada documento con el texto y los datos de ahora. Al terminar se descargan desde su ficha.</p><p><BotonAccion accion={compilar(null)} clase="boton" icono="compilar" /></p></>
          : <><p>El Word y el PDF de cada documento corresponden al texto actual.</p><p><BotonAccion accion={compilar(null)} icono="compilar" texto="Compilar de nuevo" /></p></>,
      },
      {
        id: 'aceptar', nombre: 'Probar', hecho: !!t && t.total > 0 && t.pending === 0, dato: t ? `${t.total - t.pending} de ${plural(t.total, 'caso', 'casos')}` : 'Sin casos',
        cuerpo: t ? <><p>{interna ? 'Quien pruebe' : 'El cliente'} ejecuta los casos de aceptación y se anota el resultado de cada uno.</p><p><button class="boton" type="button" onClick={() => irA('acta')}>{t.pending ? 'Registrar resultados' : 'Ver los resultados'}</button></p></>
          : <p>Los casos salen del documento de pruebas de aceptación. {s.folios.some((f) => f.type === 'pruebas-aceptacion') ? 'El documento existe, pero todavía no tiene casos PA-001, PA-002…' : 'Agrégalo al paquete para registrar la aceptación.'}</p>,
      },
      {
        id: 'firmar', nombre: interna ? 'Entregar' : 'Firmar', hecho: s.seal.readyToSign, dato: s.seal.readyToSign ? 'Lista' : sinEscribir.length ? 'Al final' : s.seal.blocking ? `${s.seal.blocking} por cerrar` : conAceptacion ? 'Falta aceptar' : 'Falta revisar',
        cuerpo: s.seal.readyToSign ? <p>{!interna ? 'La aceptación está completa. Descarga el acta y fírmala con el cliente.' : 'No queda nada por cerrar. Descarga los documentos y entrégalos.'}</p>
          : <><p>Para {interna ? 'entregar' : 'firmar'} no pueden quedar errores en la revisión final{s.seal.blocking ? `: hay ${s.seal.blocking}` : ''}{conAceptacion ? ', y los casos críticos deben estar conformes' : ''}.</p>{conAceptacion && <p><button class="boton sec" type="button" onClick={() => irA('acta')}>Ver qué falta</button></p>}</>,
      },
    ];
    return conAceptacion ? lista : lista.filter((p) => p.id !== 'aceptar');
  };

  return (
    <main class="hoja mesa" id="contenido" tabIndex={-1}>
      <div class="hoja-int ancha">
        <ErrorLectura error={error} alReintentar={recargar} />
        {!state && cargando && <p class="explica">Leyendo la entrega…</p>}
        {state && (
          <>
            <header class="mesa-cabeza">
              <h1>{teToca ? `Te toca a ti: ${tuyo.frase}` : porRevisar ? 'El paquete está creado. Primero decide qué vas a entregar' : veredicto(state.seal, state.folios, state.internal)}</h1>
              <p class="mesa-meta">
                {teToca && state.seal.state === 'blocked' && <span class="aviso-txt">{plural(state.seal.blocking, 'error impide', 'errores impiden')} entregar</span>}
                <span>{state.product.name} {state.product.version}{state.product.client && !hueco(state.product.client) ? ` para ${state.product.client}` : ''}</span>
                <span>{fijado ? <>Commit <code>{corto(fijado)}</code>{state.seal.sameCodeTree === true ? ', igual al código actual' : ''}</> : 'El commit entregado se fija al cerrar la entrega'}</span>
                {fijado && state.seal.sameCodeTree === false && <span class="aviso-txt">El código cambió después de ese commit</span>}
                {state.seal.dirty && <span class="aviso-txt">Hay cambios sin confirmar en el repositorio</span>}
                <span>Revisado {hace(state.seal.checkedAt, ahora)}</span>
                <a href="#/decisiones">Decisiones</a>
                <a href="#/ficha">Datos de la entrega</a>
              </p>
            </header>
            {sinEscribir > 0 && !teToca && faltanDatos && <p class="mientras">Mientras tanto puedes <a href="#/ficha">completar los datos de la entrega</a>.</p>}
            <TarjetaActividad />
            {datos.setup?.agent && !trabajando && (sinEscribir > 0 || sinAplicar(datos)) && (
              <p class="siguiente-chat">
                <strong>Siguiente paso:</strong> {datos.plan && Object.values(datos.plan.parts).some((p) => p.state === 'pending') ? 'toma las decisiones que sepas y luego vuelve al chat y escribe «listo».' : 'vuelve al chat y escribe «listo».'}
              </p>
            )}
            {(saltadas.length > 0 || saltando.error) && (
              <p class={saltando.error ? 'mal' : 'mientras'} role="status">
                {saltando.error ?? `Quedaron como «Todavía no lo sé»: ${saltadas.map((p) => nombreParte(p, state.internal).toLowerCase()).join(', ')}.`}{' '}
                {saltadas.length > 0 && <button class="enlace" type="button" disabled={saltando.ocupado} onClick={() => void marcar(saltadas, null)}>Deshacer</button>}
              </p>
            )}
            {/* Sin nadie trabajando, una decisión pendiente es lo primero: el agente la espera. */}
            <Camino pasos={pasos(state)} primero={!trabajando && tuyo.decisiones ? 'responder' : undefined} />
            <section class="mesa-docs" aria-labelledby="g-docs">
              <header><div><h2 id="g-docs">Documentos</h2>{leyenda.length > 0 && <p class="leyenda">{leyenda.map((t) => <span key={t}><span class={`muestra b-${t}`} aria-hidden="true" />{LEYENDA[t]}</span>)}</p>}</div><Agregar /></header>
              {state.folios.length > 0 && <ul class="fichas">{state.folios.map((f) => <Documento key={f.type} f={f} ahora={ahora} banderas={tapas.get(f.type) ?? []} />)}</ul>}
              <FueraDeLaEntrega />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
