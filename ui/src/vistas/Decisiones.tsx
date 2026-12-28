import { useState } from 'preact/hooks';
import type { PlanResponse } from '../../../src/ui/contract';
import { DESTINATIONS, HOSTED, PLAN_PARTS, type Account, type DestinationType, type PlanPart, type Tester } from '../../../src/plan';
import { ApiFailure, getPlan, patchPlan } from '../api';
import { useDatos } from '../datos';
import { estadoParte, nombreDestino, nombreParte } from '../decisiones';
import { useRecurso } from '../recurso';
import { irA, useRuta } from '../router';
import { Encabezado, ErrorLectura } from './comunes';

/** Por qué importa cada decisión, en una línea. */
const PARA: Record<PlanPart, string> = {
  destination: 'De esto depende qué manual de despliegue se escribe y qué defectos impiden entregar.',
  temporary: 'Evita que los pasos de la plataforma de prueba se mezclen con los del entorno definitivo.',
  handover: 'Fija qué promete el acta y qué tiene que poder hacer el cliente solo.',
  accounts: 'El cliente necesita saber qué cuentas son suyas y cuánto le seguirán costando.',
  support: 'Es lo que el cliente reclamará después de firmar.',
  acceptance: 'Quién prueba, dónde y cuándo, para poder firmar.',
};

/** Lo mismo cuando no hay cliente. */
const PARA_INTERNA: Partial<Record<PlanPart, string>> = {
  accounts: 'Qué cuentas hay, a nombre de quién y cuánto cuestan.',
  support: 'A quién se acude cuando algo falla.',
  acceptance: 'Quién prueba, dónde y cuándo.',
};

type Borrador = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** El formulario de una parte con lo que dice hoy el archivo. */
function inicial(part: PlanPart, datos: PlanResponse): Borrador {
  const v = datos.plan[part];
  const objeto = v && typeof v === 'object' && !Array.isArray(v) ? (v as Borrador) : {};
  if (part === 'handover') return { scope: v && v !== 'unknown' ? v : '' };
  if (part === 'accounts') return { none: v === 'none', rows: Array.isArray(v) ? v.map((r) => ({ ...r })) : [] };
  if (part === 'temporary') return { ...objeto, used: v === 'none' ? 'none' : v && v !== 'unknown' ? 'yes' : '', url: datos.temporaryUrl ?? '' };
  if (part === 'support') return { ...objeto, contact: { name: '', phone: '', email: '', ...datos.supportContact } };
  if (part === 'acceptance') return { ...objeto, testers: Array.isArray(objeto.testers) ? objeto.testers.map((t: Tester) => ({ ...t })) : [] };
  return { ...objeto };
}

/** Lo que se envía; null cuando todavía no hay nada que guardar. */
function valor(part: PlanPart, b: Borrador): unknown {
  if (part === 'destination') return b.type ? b : null;
  if (part === 'handover') return b.scope || null;
  if (part === 'accounts') return b.none ? 'none' : b.rows.length ? b.rows : null;
  if (part === 'temporary') {
    if (b.used === 'none') return 'none';
    const { used, ...resto } = b;
    return used ? resto : null;
  }
  if (part === 'support') {
    const { contact, ...resto } = b;
    return { ...resto, ...(Object.values(contact).some((x) => String(x ?? '').trim()) ? { contact } : {}) };
  }
  return b;
}

function Campo({ id, nombre, valor: v, alCambiar, ayuda, tipo = 'text', largo = false }: { id: string; nombre: string; valor: string | undefined; alCambiar: (v: string) => void; ayuda?: string; tipo?: 'text' | 'date'; largo?: boolean }) {
  return (
    <div class="dato">
      <label for={id}>{nombre}</label>
      {largo
        ? <textarea id={id} rows={2} maxLength={600} value={v ?? ''} onInput={(e) => alCambiar(e.currentTarget.value)} aria-describedby={ayuda ? `${id}-a` : undefined} />
        : <input id={id} type={tipo as 'date'} maxLength={200} autocomplete="off" value={v ?? ''} onInput={(e) => alCambiar(e.currentTarget.value)} aria-describedby={ayuda ? `${id}-a` : undefined} />}
      {ayuda && <p class="ayuda" id={`${id}-a`}>{ayuda}</p>}
    </div>
  );
}

function Opciones({ nombre, leyenda, opciones, elegida, alElegir }: { nombre: string; leyenda: string; opciones: Array<[string, string, string?]>; elegida: string | undefined; alElegir: (v: string) => void }) {
  return (
    <fieldset class="opciones">
      <legend>{leyenda}</legend>
      {opciones.map(([v, texto, nota]) => (
        <label key={v} class={elegida === v ? 'elegida' : ''}>
          <input type="radio" name={nombre} value={v} checked={elegida === v} onChange={() => alElegir(v)} />
          <span>{texto}{nota && <small class="ayuda">{nota}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Formulario({ part, b, cambiar, datos, interna }: { part: PlanPart; b: Borrador; cambiar: (nuevo: Borrador) => void; datos: PlanResponse; interna: boolean }) {
  const poner = (clave: string) => (v: string) => cambiar({ ...b, [clave]: v });
  if (part === 'destination') {
    const encaja = (t: DestinationType): string | undefined =>
      t === 'mobile' ? (datos.hints.mobile ? 'Tu repositorio tiene una aplicación Android.' : undefined) : t === 'server' && datos.hints.docker ? 'Tu repositorio tiene Docker.' : undefined;
    // Primero las que encajan con el repositorio; las demás no se esconden.
    const orden = [...DESTINATIONS].sort((a, c) => Number(!encaja(a)) - Number(!encaja(c)));
    const tipo = b.type as DestinationType | undefined;
    return (
      <>
        <Opciones nombre="destino" leyenda={interna ? '¿Dónde se va a usar?' : '¿Dónde lo usará el cliente?'} elegida={tipo} alElegir={poner('type')} opciones={orden.map((t) => [t, nombreDestino(t, interna), encaja(t)])} />
        {tipo === 'cloud' && <Campo id="dec-servicio" nombre="¿Qué servicio en la nube?" valor={b.service} alCambiar={poner('service')} ayuda={interna ? undefined : 'En la cuenta del cliente.'} />}
        {tipo && tipo !== 'mobile' && <Campo id="dec-sistema" nombre="Sistema operativo (si se sabe)" valor={b.system} alCambiar={poner('system')} />}
        {tipo && HOSTED.includes(tipo) && (
          <>
            <Campo id="dec-dominio" nombre="Dominio o dirección" valor={b.domain} alCambiar={poner('domain')} />
            <Campo id="dec-https" nombre="HTTPS" valor={b.https} alCambiar={poner('https')} ayuda={interna ? 'Por ejemplo, certificado automático.' : 'Por ejemplo, certificado automático o el que entregue el cliente.'} />
          </>
        )}
        {tipo && <Campo id="dec-opera" nombre="¿Quién lo operará después?" valor={b.operator} alCambiar={poner('operator')} />}
        {tipo && tipo !== 'mobile' && datos.hints.mobile && <Campo id="dec-app" nombre="¿Cómo llega la aplicación móvil a los usuarios?" valor={b.distribution} alCambiar={poner('distribution')} />}
      </>
    );
  }
  if (part === 'temporary') {
    return (
      <>
        <Opciones nombre="temporal" leyenda="¿Hay un entorno temporal donde se muestra o se prueba?" elegida={b.used} alElegir={poner('used')} opciones={[['yes', 'Sí, hay un entorno temporal'], ['none', 'No hay']]} />
        {b.used === 'yes' && (
          <>
            <Campo id="dec-plataforma" nombre="Plataforma" valor={b.platform} alCambiar={poner('platform')} />
            <Campo id="dec-url" nombre="Dirección (URL)" valor={b.url} alCambiar={poner('url')} />
            <Campo id="dec-hasta" nombre="Disponible hasta" tipo="date" valor={b.until} alCambiar={poner('until')} />
            <Opciones nombre="migrar" leyenda="¿Hay que trasladar sus datos?" elegida={b.moveData} alElegir={poner('moveData')} opciones={[['yes', 'Sí, se trasladan'], ['no', 'No se trasladan']]} />
          </>
        )}
      </>
    );
  }
  if (part === 'handover') {
    return <Opciones nombre="entrega" leyenda="¿Qué recibe el cliente?" elegida={b.scope} alElegir={poner('scope')} opciones={[['source', 'El código fuente'], ['running', 'El sistema instalado y funcionando'], ['both', 'Las dos cosas']]} />;
  }
  if (part === 'accounts') {
    const filas = b.rows as Account[];
    const fila = (i: number, cambios: Partial<Account>) => cambiar({ ...b, rows: filas.map((f, k) => (k === i ? { ...f, ...cambios } : f)) });
    const tipo = datos.plan.destination && datos.plan.destination !== 'unknown' ? datos.plan.destination.type : null;
    const sugeridas = [...(tipo === 'server' || tipo === 'cloud' ? ['Servidor', 'Dominio'] : []), ...datos.suggestedAccounts].filter((s) => !filas.some((f) => f.service === s));
    return (
      <>
        <label class="casilla"><input type="checkbox" checked={b.none} onChange={(e) => cambiar({ ...b, none: e.currentTarget.checked })} />No se necesita ninguna cuenta de terceros</label>
        {!b.none && (
          <>
            {filas.map((f, i) => (
              <fieldset class="fila-dec" key={i}>
                <legend>Cuenta {i + 1}</legend>
                <Campo id={`dec-serv-${i}`} nombre="Servicio" valor={f.service} alCambiar={(v) => fila(i, { service: v })} />
                <Campo id={`dec-titular-${i}`} nombre="A nombre de quién" valor={f.owner} alCambiar={(v) => fila(i, { owner: v })} />
                <Campo id={`dec-paga-${i}`} nombre="Quién la paga" valor={f.payer} alCambiar={(v) => fila(i, { payer: v })} />
                <button class="enlace" type="button" aria-label={`Quitar la cuenta ${i + 1}`} onClick={() => cambiar({ ...b, rows: filas.filter((_, k) => k !== i) })}>Quitar</button>
              </fieldset>
            ))}
            <div class="fila-botones">
              <button class="boton sec" type="button" onClick={() => cambiar({ ...b, rows: [...filas, { service: '' }] })}>Agregar cuenta</button>
              {sugeridas.map((s) => <button key={s} class="boton plano" type="button" onClick={() => cambiar({ ...b, rows: [...filas, { service: s }] })}>+ {s}</button>)}
            </div>
            {sugeridas.length > 0 && <p class="ayuda">Las sugerencias salen de las variables que usa el repositorio. Agrega solo las que correspondan.</p>}
          </>
        )}
        <p class="ayuda">Solo quién tiene y quién paga cada cuenta. Los accesos se entregan aparte y nunca se escriben aquí.</p>
      </>
    );
  }
  if (part === 'support') {
    const contacto = (clave: string) => (v: string) => cambiar({ ...b, contact: { ...b.contact, [clave]: v } });
    return (
      <>
        {!interna && (
          <>
            <Campo id="dec-duracion" nombre="Duración de la garantía" valor={b.duration} alCambiar={poner('duration')} ayuda="Si no hay garantía, escríbelo." />
            <Campo id="dec-inicio" nombre="Desde cuándo se cuenta" valor={b.start} alCambiar={poner('start')} />
            <Campo id="dec-cubre" nombre="Qué cubre" largo valor={b.covered} alCambiar={poner('covered')} />
            <Campo id="dec-no-cubre" nombre="Qué no cubre" largo valor={b.excluded} alCambiar={poner('excluded')} />
          </>
        )}
        <Campo id="dec-contacto" nombre="Contacto de soporte" valor={b.contact.name} alCambiar={contacto('name')} ayuda="Persona o mesa de ayuda." />
        <Campo id="dec-correo" nombre="Correo de soporte" valor={b.contact.email} alCambiar={contacto('email')} />
        <Campo id="dec-telefono" nombre="Teléfono de soporte" valor={b.contact.phone} alCambiar={contacto('phone')} />
        <Campo id="dec-horario" nombre="Horario de atención" valor={b.hours} alCambiar={poner('hours')} />
        <Campo id="dec-plazo" nombre="Plazo de respuesta" valor={b.response} alCambiar={poner('response')} />
      </>
    );
  }
  const probadores = b.testers as Tester[];
  const probador = (i: number, cambios: Partial<Tester>) => cambiar({ ...b, testers: probadores.map((t, k) => (k === i ? { ...t, ...cambios } : t)) });
  return (
    <>
      {probadores.map((t, i) => (
        <fieldset class="fila-dec" key={i}>
          <legend>Persona que prueba {i + 1}</legend>
          <Campo id={`dec-nombre-${i}`} nombre="Nombre" valor={t.name} alCambiar={(v) => probador(i, { name: v })} />
          <Campo id={`dec-rol-${i}`} nombre="Rol que prueba (si se sabe)" valor={t.role} alCambiar={(v) => probador(i, { role: v })} />
          <button class="enlace" type="button" aria-label={`Quitar a la persona ${i + 1}`} onClick={() => cambiar({ ...b, testers: probadores.filter((_, k) => k !== i) })}>Quitar</button>
        </fieldset>
      ))}
      <div class="fila-botones">
        <button class="boton sec" type="button" onClick={() => cambiar({ ...b, testers: [...probadores, { name: '' }] })}>Agregar persona</button>
      </div>
      {datos.roles.length > 0 && <p class="ayuda">Roles del sistema: {datos.roles.join(', ')}.</p>}
      <Campo id="dec-donde" nombre="Dónde se prueba" valor={b.where} alCambiar={poner('where')} />
      <Campo id="dec-desde" nombre="Desde" tipo="date" valor={b.from} alCambiar={poner('from')} />
      <Campo id="dec-hasta-pa" nombre="Hasta" tipo="date" valor={b.to} alCambiar={poner('to')} />
    </>
  );
}

const lista = (docs: Array<{ title: string }>): string => docs.map((d) => d.title).join(', ');

export function Decisiones() {
  const { state, error, recargar } = useDatos();
  const interna = !!state?.internal;
  const recurso = useRecurso(getPlan, ['state']);
  const { params } = useRuta();
  const [guardado, setGuardado] = useState<PlanResponse | null>(null);
  /** Lo escrito sin guardar de cada parte: cambiar de parte no lo pierde. */
  const [borradores, setBorradores] = useState<Partial<Record<PlanPart, Borrador>>>({});
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ part: PlanPart; ok: boolean; texto: string } | null>(null);

  const datos = guardado && guardado.etag === recurso.datos?.etag ? guardado : recurso.datos;
  const pedida = params.get('parte') as PlanPart | null;
  const partes = PLAN_PARTS.filter((p) => !datos?.parts[p].skipped);
  const part: PlanPart = pedida && partes.includes(pedida) ? pedida : 'destination';
  const n = partes.indexOf(part);
  const ir = (p: PlanPart): void => irA('decisiones', { parte: p });

  const cuerpo = (): preact.JSX.Element => {
    if (!datos) return <p class={recurso.error ? 'mal' : 'ayuda'}>{recurso.error ?? 'Leyendo handover.yaml…'}</p>;
    const info = datos.parts[part];
    const b = borradores[part] ?? inicial(part, datos);
    const escrito = borradores[part] !== undefined;
    const destino = datos.plan.destination && datos.plan.destination !== 'unknown' ? datos.plan.destination.type : null;
    const porRevisar = part === 'destination' && escrito && b.type && b.type !== destino ? info.documents.filter((d) => d.written) : [];

    const guardar = async (value: unknown): Promise<void> => {
      if (value === null || ocupado) return;
      setOcupado(true);
      setAviso(null);
      try {
        const r = await patchPlan(datos.etag, { part, value });
        setGuardado(r.cuerpo);
        setBorradores(({ [part]: _, ...resto }) => resto);
        const revisar = r.cuerpo.revise ?? [];
        setAviso({
          part,
          ok: true,
          texto: value === 'unknown'
            ? `Anotado que todavía no lo sabes.${info.documents.length ? ` Llevarán la pregunta: ${lista(info.documents)}.` : ''}`
            : revisar.length
              ? `Guardado. El destino cambió: conviene revisar ${revisar.join(', ')}. Ya va anotado en el encargo.`
              : 'Decisión guardada en handover.yaml.',
        });
        recurso.recargar();
        recargar();
      } catch (e) {
        const conflicto = e instanceof ApiFailure && e.status === 409;
        if (conflicto) recurso.recargar();
        setAviso({ part, ok: false, texto: conflicto ? 'handover.yaml cambió mientras escribías. No se guardó; lo que escribiste sigue aquí. Guarda otra vez.' : `${e instanceof ApiFailure ? e.message : 'No se pudo hablar con handover.'} Lo que escribiste sigue aquí.` });
      } finally {
        setOcupado(false);
      }
    };

    return (
      <div class="decisiones">
        <nav aria-label={interna ? 'Las decisiones' : 'Las seis decisiones'}>
          <ol>
            {partes.map((p) => (
              <li key={p}>
                <button type="button" aria-current={p === part ? 'step' : undefined} onClick={() => ir(p)}>
                  <span>{nombreParte(p, interna)}</span>
                  <small class={`est-${datos.parts[p].state}`}>{borradores[p] ? 'Sin guardar' : estadoParte(datos.parts[p])}</small>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <form class="ficha-entrega" noValidate onSubmit={(e) => { e.preventDefault(); void guardar(valor(part, b)); }}>
          <header>
            <h2>{nombreParte(part, interna)}</h2>
            <p>{(interna && PARA_INTERNA[part]) || PARA[part]}</p>
            <p class="ayuda">{info.documents.length ? `Afecta a: ${lista(info.documents)}.` : 'Ningún documento de esta entrega la usa.'}</p>
          </header>
          <Formulario key={part} part={part} b={b} datos={datos} interna={interna} cambiar={(nuevo) => { setBorradores((x) => ({ ...x, [part]: nuevo })); setAviso(null); }} />
          {porRevisar.length > 0 && <p class="aviso-ocre" role="status">Ya están escritos {lista(porRevisar)}. Al guardar se anotará que hay que revisarlos.</p>}
          <div class="ficha-pie">
            <button class="boton" type="submit" disabled={!escrito || valor(part, b) === null || ocupado}>{ocupado ? 'Guardando…' : 'Guardar decisión'}</button>
            <button class="boton sec" type="button" disabled={ocupado} onClick={() => void guardar('unknown')}>Todavía no lo sé</button>
          </div>
          {aviso && aviso.part === part && <p class={aviso.ok ? 'ayuda' : 'mal'} role={aviso.ok ? 'status' : 'alert'}>{aviso.texto}</p>}
          <div class="ficha-pie">
            <button class="boton plano" type="button" disabled={n === 0} onClick={() => ir(partes[n - 1])}>Anterior</button>
            {n < partes.length - 1
              ? <button class="boton plano" type="button" onClick={() => ir(partes[n + 1])}>Siguiente</button>
              : <button class="boton plano" type="button" onClick={() => irA('mesa')}>Terminar</button>}
          </div>
        </form>
      </div>
    );
  };

  return (
    <main class="hoja" id="contenido" tabIndex={-1}>
      <div class="hoja-int">
        <ErrorLectura error={error} alReintentar={recargar} />
        <Encabezado titulo="Decisiones">
          <p class="explica">{datos && Object.values(datos.parts).some((p) => p.documents.some((d) => d.written)) ? 'Estas respuestas completan los documentos ya escritos.' : 'Lo que hay que decidir antes de escribir.'} Nada es obligatorio y puedes cambiarlo después. <a href="#/mesa">Volver a Entrega</a></p>
        </Encabezado>
        {cuerpo()}
      </div>
    </main>
  );
}
