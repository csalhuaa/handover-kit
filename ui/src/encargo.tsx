import { useState } from 'preact/hooks';
import { useDatos, type Datos } from './datos';
import { nombreDestino, nombreParte, porDecidir } from './decisiones';
import { plural, tituloPendiente } from './format';
import { Icono } from './iconos';
import { MOVIL, useMedia } from './lista';
import { HOSTED, REVISE_PREFIX } from '../../src/plan';
import { decisionDe } from './tuyo';

const MAX = 12;
/** Las órdenes del kit, también las que llegan dentro de un aviso; no toca `docs/handover` ni `handover.yaml`. */
const COMANDO = /(?<![\w./\\-])handover (?=(?:build|check|context|diagrams|doctor|extract|guide|init|lint|new|package|recapture|results|review|set-commit|status|sync|test|ui)\b)/g;

/** Lo que el agente tiene por hacer, contado para mostrarlo junto al botón. */
export function trabajoAgente({ state, items, notas, hallazgos }: Pick<Datos, 'state' | 'items' | 'notas'> & Partial<Pick<Datos, 'hallazgos'>>) {
  const abiertas = notas.filter((n) => n.status === 'open' && !n.target?.finding);
  /** Hallazgos abiertos que la persona aprobó corregir en el código, con su decisión. */
  const aprobados = (hallazgos?.findings ?? []).flatMap((f) => {
    const nota = f.status === 'open' ? decisionDe(notas, f.id) : undefined;
    return nota?.decision === 'agent' ? [{ hallazgo: f, nota }] : [];
  });
  return {
    sinEscribir: state?.folios.filter((f) => f.content === 'template') ?? [],
    abiertas,
    // El aviso de «notas abiertas» no se cuenta aparte cuando lo único abierto son las decisiones aprobadas.
    pendientes: items.filter((i) => i.owner === 'agent' && !i.finding && !(i.rule === 'review-open' && aprobados.length && !abiertas.length)),
    aprobados,
  };
}

/** Los dos encargos: primero revisar el sistema y parar, o escribir los documentos. */
export type Modo = 'revisar' | 'escribir';
export const NOMBRE_MODO: Record<Modo, string> = { revisar: 'revisar el sistema', escribir: 'escribir' };

type DatosEncargo = Pick<Datos, 'state' | 'items' | 'notas' | 'setup'> & Partial<Pick<Datos, 'hallazgos' | 'plan'>>;

/** Sin nada escrito y sin un solo hallazgo, nadie ha mirado todavía el sistema. */
export function modoPorDefecto({ state, hallazgos }: DatosEncargo): Modo {
  const folios = state?.folios ?? [];
  return folios.length > 0 && folios.every((f) => f.content === 'template') && !hallazgos?.findings.length ? 'revisar' : 'escribir';
}

const DOCTOR = 'Ejecuta `handover doctor` y aprovecha lo que esté disponible: draw.io para los diagramas de arquitectura y despliegue, Mermaid para los flujos y Chromium o adb para capturas reales. Si falta algo necesario, dime el comando para instalarlo y no lo instales sin mi aprobación.';

/** Lo decidido sobre el destino y lo que sigue sin decidir, para que el agente no lo suponga. */
function pasosDecisiones({ plan, state }: DatosEncargo): string[] {
  const interna = state?.internal;
  const out: string[] = [];
  const destino = plan?.plan.destination;
  if (destino && destino !== 'unknown') {
    const detalle = [destino.service, destino.system, HOSTED.includes(destino.type) ? destino.domain : undefined].filter(Boolean).join(', ');
    out.push(`${interna ? 'El sistema se usará' : 'El cliente usará el sistema'} así (\`delivery.plan\` en \`handover.yaml\`): ${nombreDestino(destino.type, interna)}${detalle ? ` (${detalle})` : ''}. Todo se juzga y se escribe para ese destino.`);
  }
  const faltan = porDecidir(plan);
  if (faltan.length) {
    out.push(`Todavía no está decidido: ${faltan.map((p) => nombreParte(p, interna).toLowerCase()).join(', ')}. No lo inventes ni lo deduzcas: deja los bloques del kit, que lo imprimen como pregunta.`);
  }
  return out;
}

function pasoNotas(abiertas: Datos['notas']): string {
  const revisar = [...new Set(abiertas.filter((n) => n.prompt?.startsWith(REVISE_PREFIX)).map((n) => n.target.document))];
  return `Aplica mis ${plural(abiertas.length, 'nota abierta', 'notas abiertas')}: léelas con \`handover review list --open\`, haz el cambio en el documento y cierra cada una con \`handover review resolve <id> --note "qué cambiaste"\`.${revisar.length ? ` Cambió el destino de la entrega: revisa enteros ${revisar.map((t) => `\`${t}\``).join(', ')}.` : ''}`;
}

const SOLO_INTERFAZ = 'Puede que solo esté mirando la interfaz: lo que necesite de mí va en el paquete (un hallazgo o un `[por confirmar: ¿…?]`), no solo en el chat. No cambies el código del producto por hallazgos que no aprobé, ni entregues por mi silencio.';

/** El encargo que se pega en Claude Code (u otro agente con las skills del kit). Uno solo, con dos modos. */
export function textoEncargo(d: DatosEncargo, modo: Modo = modoPorDefecto(d)): string {
  const { state } = d;
  if (!state) return '';
  const { sinEscribir, abiertas, pendientes, aprobados } = trabajoAgente(d);
  const pasos: string[] = [DOCTOR, ...pasosDecisiones(d)];
  if (aprobados.length) pasos.push(pasoAprobados(aprobados));
  if (abiertas.length) pasos.push(pasoNotas(abiertas));
  if (modo === 'revisar') {
    pasos.push('Revisa el sistema antes de escribir: ejecuta el producto en una copia desechable (un clon limpio, con sus propios contenedores), recorre cada rol y el arranque como lo haría el destino, y registra cada defecto o riesgo en `findings.yaml` (`handover guide findings`), con `affects` y, si lo hay, `workaround`. Lo que impida usar el producto en el destino elegido es `blocker`, y su `note` lo dice. Cómo: `handover guide workflow`.');
    pasos.push('Detente ahí: no escribas ni corrijas documentos. Resume los hallazgos por gravedad y espera a que yo decida en la interfaz qué se corrige antes de escribir.');
    pasos.push(SOLO_INTERFAZ);
    return envolver(d, `Revisa el sistema antes de escribir la entrega de ${state.product.name} v${state.product.version}`, pasos);
  }
  if (sinEscribir.length) {
    pasos.push(`Escribe los documentos que siguen con el texto de la plantilla, cada uno con su skill y verificando contra el código:\n${sinEscribir.map((f) => `   - ${f.title} (\`${f.type}\`)`).join('\n')}`);
  }
  const mudas = pendientes.filter((i) => i.rule === 'unresolved-marker' && !i.reviewId);
  if (mudas.length) {
    pasos.push(`Hay ${plural(mudas.length, 'marca que no dice', 'marcas que no dicen')} qué falta, y así no las puedo responder. Lee \`handover guide markers\` y resuelve cada una: comprueba tú lo que esté en el código, registra defectos y decisiones como hallazgos, y déjame solo preguntas concretas (\`[por confirmar: ¿…?]\`). \`handover check --verbose\` las lista.`);
  }
  if (pendientes.some((i) => i.rule === 'deps-noassertion')) {
    pasos.push('Identifica las licencias pendientes, una por proveedor, como explica `handover guide sbom`: prueba primero a descargar el POM sin credenciales, busca el resto en la fuente oficial, regístralas en `notes/dependencies.yaml` (un patrón por proveedor y claves propias para los paquetes con otra licencia) con su fuente y no adivines ninguna. Si las condiciones obligan al cliente a algo (cuenta activa, pago, atribución), anótalo como hallazgo.');
  }
  const decididas = pendientes.filter((i) => i.plan?.done);
  if (decididas.length) pasos.push(pasoDecididas(decididas));
  // Lo que ya tiene su propio paso no se repite en la lista.
  const aparte = ['unresolved-marker', 'deps-noassertion', ...(abiertas.length ? ['review-open'] : [])];
  const resto = pendientes.filter((i) => !aparte.includes(i.rule) && !i.plan?.done);
  if (resto.length) {
    const lista = resto.slice(0, MAX).map((i) => `   - ${tituloPendiente(i)}${i.file ? ` (${i.file}${i.line ? `:${i.line}` : ''})` : ''}`);
    if (resto.length > MAX) lista.push(`   - y ${resto.length - MAX} más, que verás con \`handover check\``);
    const comprobaciones = resto.some((i) => i.rule === 'pending-verification')
      ? '\nLo que empieza por «Comprobar:» es una comprobación: hazla, o déjala como `[por verificar: …]` diciendo qué falta; no la quites reescribiendo el texto. Las preguntas concretas para mí siguen siendo preguntas.'
      : '';
    pasos.push(`Corrige lo que marcó la revisión del kit:\n${lista.join('\n')}${comprobaciones}`);
  }
  pasos.push('Haz la revisión cruzada: lee todos los documentos de la entrega contra `findings.yaml`, `delivery.plan` y entre sí, y corrige las contradicciones (`handover guide workflow`).');
  pasos.push('Compila con `handover build --all`, corre `handover check` y dime qué queda abierto. Lo que solo yo sepa, déjamelo como una pregunta que se entienda sin abrir el documento (`[por confirmar: ¿…?]`); la respondo en la interfaz.');
  pasos.push('No escribas, corrijas ni cites los documentos que están fuera de la entrega (`included: false`). Antes de empezar cada documento vuelve a leer `documents` en `handover.yaml`: puedo cambiar la lista mientras trabajas.');
  pasos.push(SOLO_INTERFAZ);
  return envolver(d, `Trabaja en la entrega de ${state.product.name} v${state.product.version}`, pasos);
}

/** Preguntas escritas en los documentos que la persona ya respondió en «Decisiones». */
function pasoDecididas(items: Datos['items']): string {
  const lista = items.map((i) => `   - ${tituloPendiente(i)}${i.file ? ` (${i.file}${i.line ? `:${i.line}` : ''}${i.occurrences > 1 ? ` y ${i.occurrences - 1} más` : ''})` : ''}`);
  return `Ya respondí esto en «Decisiones»; no me lo preguntes otra vez. Reemplaza cada marca por el bloque del kit que lo imprime o por el dato de \`delivery\` en \`handover.yaml\` (\`handover guide plan\`):\n${lista.join('\n')}`;
}

type Aprobados = ReturnType<typeof trabajoAgente>['aprobados'];

function pasoAprobados(aprobados: Aprobados): string {
  const lista = aprobados.map(({ hallazgo, nota }) => `   - ${hallazgo.id} (${nota.id}): ${hallazgo.title}${nota.reply ? `. Mi comentario: ${nota.reply.replace(/\s+/g, ' ')}` : ''}`);
  return `Corrige en el código del producto los hallazgos que aprobé, y ningún otro:\n${lista.join('\n')}\n   Para cada uno: corrígelo, ejecuta las pruebas del proyecto, haz commit en el repositorio sin hacer push, márcalo \`fixed\` con \`fix.commit\` en \`findings.yaml\` y cierra mi decisión con \`handover review resolve <id> --note "qué cambiaste"\`. Al terminar, vuelve a fijar el commit entregado con \`handover set-commit\` y compila de nuevo.`;
}

/** La cabecera común (carpeta, skill y orden del kit) y los pasos numerados. */
function envolver({ setup }: Pick<Datos, 'setup'>, inicio: string, pasos: string[]): string {
  const kit = setup?.kit;
  const comando = kit?.command ?? 'handover';
  // Sin las skills instaladas, el agente las lee de la carpeta del kit.
  const skills = kit?.skillsDir
    ? ` Si no la tienes disponible, antes de empezar lee \`${kit.skillsDir}/entrega/SKILL.md\` y la skill de cada documento, en \`${kit.skillsDir}/<tipo de documento>/SKILL.md\`.`
    : '';
  const instalado = comando === 'handover' ? '' : `\n\nEl comando \`handover\` no está instalado: donde las skills o las guías escriban \`handover\`, ejecuta \`${comando}\`.`;
  const lista = pasos.map((p, i) => `${i + 1}. ${p}`).join('\n').replace(COMANDO, () => `${comando} `);
  return `${inicio}, en \`${setup?.packageDir ?? 'docs/handover'}\`, con la skill \`entrega\`.${skills}${instalado}\n\n${lista}\n`;
}

/** Lo que la persona dejó en la interfaz y el agente no ha aplicado. «Lo corrijo yo» no es para el agente. */
export function sinAplicar({ notas, hallazgos }: Pick<Datos, 'notas'> & Partial<Pick<Datos, 'hallazgos'>>): { total: number; frase: string } | null {
  const abiertas = new Set(hallazgos?.findings.filter((f) => f.status === 'open').map((f) => f.id));
  const suyas = notas.filter((n) => n.status === 'open' && (!n.target?.finding || (n.decision === 'agent' && (!hallazgos || abiertas.has(n.target.finding)))));
  if (suyas.length === 0) return null;
  const respuestas = suyas.filter((n) => n.kind === 'answer').length;
  const comentarios = suyas.filter((n) => n.kind === 'comment').length;
  const correcciones = suyas.filter((n) => n.decision === 'agent').length;
  const cambios = suyas.length - respuestas - comentarios - correcciones;
  const partes = [
    respuestas ? plural(respuestas, 'respuesta', 'respuestas') : '',
    comentarios ? plural(comentarios, 'comentario', 'comentarios') : '',
    correcciones ? plural(correcciones, 'corrección aprobada', 'correcciones aprobadas') : '',
    cambios ? plural(cambios, 'cambio pedido', 'cambios pedidos') : '',
  ].filter(Boolean);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0];
  // Solo respuestas y correcciones es femenino; con un comentario o un cambio, masculino.
  const o = comentarios || cambios ? 'o' : 'a';
  const s = suyas.length === 1 ? '' : 's';
  return { total: suyas.length, frase: `${lista} guardad${o}${s}. El agente todavía no l${o}${s} ha aplicado.` };
}

/** El aviso corto para la conversación que ya está abierta: se entiende solo, como el encargo. */
export function textoAviso(d: DatosEncargo): string {
  const { state } = d;
  if (!state || !sinAplicar(d)) return '';
  const { aprobados, pendientes } = trabajoAgente(d);
  const decididas = pendientes.filter((i) => i.plan?.done);
  const pasos = [
    'Lee lo que dejé con `handover review list --open`.',
    'Aplica cada respuesta, comentario o cambio en todos los lugares donde corresponda (una misma respuesta puede servir para varios documentos) y cierra cada uno con `handover review resolve <id> --note "qué cambiaste"`.',
    ...(aprobados.length ? [pasoAprobados(aprobados)] : []),
    ...(decididas.length ? [pasoDecididas(decididas)] : []),
    'No cambies el código del producto por hallazgos que no aprobé, ni escribas en documentos fuera de la entrega (`included: false`).',
    'Compila con `handover build --all`, corre `handover check` y dime qué queda abierto; lo que solo yo sepa, déjalo en el paquete como `[por confirmar: ¿…?]`.',
  ];
  return envolver(d, `Dejé cambios en la interfaz de handover para la entrega de ${state.product.name} v${state.product.version}`, pasos);
}

/** Aviso fijo al pie mientras quede algo sin aplicar: nada se envía solo. No toma el foco. */
export function AvisoAgente() {
  const datos = useDatos();
  const movil = useMedia(MOVIL);
  const pendiente = sinAplicar(datos);
  if (!pendiente) return null;
  const completo = (
    <>
      <span>Si ya cerraste esa conversación:</span>
      <BotonCopiar texto={textoEncargo(datos)} etiqueta={`Copiar el encargo completo: ${NOMBRE_MODO[modoPorDefecto(datos)]}`} clase="boton plano" />
    </>
  );
  return (
    <section class="aviso-agente" aria-label="Para el agente">
      <p role="status"><strong>{pendiente.frase}</strong> No se le envía nada automáticamente.</p>
      <div>
        {datos.setup?.agent
          ? <span>Cuando termines de responder, vuelve al chat y escribe «listo».</span>
          : <>{!movil && <span>Cuando termines de responder, avísale:</span>}<BotonCopiar texto={textoAviso(datos)} etiqueta="Copiar aviso para el agente" /></>}
        {/* La segunda salida se pliega en el teléfono, y siempre que el agente espera en el chat. */}
        {movil || datos.setup?.agent
          ? <details><summary>{datos.setup?.agent ? 'Usar otra ventana u otro agente' : 'Más opciones'}</summary><div>{datos.setup?.agent && <BotonCopiar texto={textoAviso(datos)} etiqueta="Copiar aviso para el agente" />}{completo}</div></details>
          : completo}
      </div>
    </section>
  );
}

export function BotonCopiar({ texto, etiqueta, clase = 'boton sec', alCopiar }: { texto: string; etiqueta: string; clase?: string; alCopiar?: () => void }) {
  const [estado, setEstado] = useState<'' | 'ok' | 'error'>('');
  const copiar = async (): Promise<void> => {
    try {
      alCopiar?.();
      await navigator.clipboard.writeText(texto);
      setEstado('ok');
      setTimeout(() => setEstado(''), 2500);
    } catch {
      setEstado('error');
    }
  };
  return (
    <>
      <button class={clase} type="button" onClick={() => void copiar()}><Icono n={estado === 'ok' ? 'visto' : 'copiar'} />{estado === 'ok' ? 'Copiado' : etiqueta}</button>
      <span class="sr" role="status">{estado === 'ok' ? 'Copiado al portapapeles' : ''}</span>
      {estado === 'error' && <span class="mal" role="alert">No se pudo copiar. Selecciona el texto y cópialo a mano.</span>}
    </>
  );
}

/** El encargo a la vista y su botón de copiar. */
export function Encargo({ abierto = false }: { abierto?: boolean }) {
  const datos = useDatos();
  const principal = modoPorDefecto(datos);
  /** El que se ve y el último copiado: siempre se sabe cuál es cuál. */
  const [elegido, setElegido] = useState<Modo | null>(null);
  const visto = principal === 'revisar' ? (elegido ?? principal) : principal;
  const texto = textoEncargo(datos, visto);
  const otro = principal === 'revisar';
  /** Con el agente esperando en el chat, copiar el encargo es la otra salida y no la principal. */
  const agente = !!datos.setup?.agent;
  const botones = (
    <>
      <BotonCopiar texto={textoEncargo(datos, principal)} etiqueta={otro ? 'Revisar el sistema primero' : 'Copiar el encargo: escribir'} clase={datos.trabajando || agente ? 'boton sec' : 'boton'} alCopiar={() => setElegido(principal)} />
      {otro && <BotonCopiar texto={textoEncargo(datos, 'escribir')} etiqueta="Escribir directamente" alCopiar={() => setElegido('escribir')} />}
      {datos.trabajando && <p class="ayuda aviso-ocre">El agente parece estar trabajando. Espera a que termine antes de copiarlo otra vez.</p>}
    </>
  );
  const ver = (
    <details open={abierto}>
      <summary>Ver el encargo: {NOMBRE_MODO[visto]}</summary>
      <pre tabIndex={0} aria-label="Texto del encargo">{texto}</pre>
    </details>
  );
  if (agente) {
    return (
      <div class="encargo">
        <p><strong>Vuelve al chat y escribe «listo».</strong> Tu agente sigue desde ahí.</p>
        <details class="encargo-otro">
          <summary>Usar otra ventana u otro agente</summary>
          <div class="encargo-acciones">{botones}<p class="ayuda">Pégalo en una sola ventana abierta en la carpeta del repositorio.</p></div>
          {ver}
        </details>
      </div>
    );
  }
  return (
    <div class="encargo">
      {otro && <p>Primero conviene que el agente pruebe el sistema y te muestre los defectos, para decidir qué se corrige antes de escribir.</p>}
      <div class="encargo-acciones">
        {botones}
        <p class="ayuda">Es el único encargo: el mismo en todas las pantallas, y se actualiza solo. Pégalo en una sola ventana de Claude Code abierta en la carpeta del repositorio. Cuando termine, vuelve aquí, responde las preguntas nuevas y cópialo otra vez para la siguiente vuelta, en una conversación nueva.</p>
      </div>
      {ver}
    </div>
  );
}
