import { useState } from 'preact/hooks';
import { useDatos, type Datos } from './datos';
import { plural, tituloPendiente } from './format';
import { Icono } from './iconos';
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

/** El encargo que se pega en Claude Code (u otro agente con las skills del kit). */
export function textoEncargo(d: Pick<Datos, 'state' | 'items' | 'notas' | 'setup'> & Partial<Pick<Datos, 'hallazgos'>>): string {
  const { state, setup } = d;
  if (!state) return '';
  const { sinEscribir, abiertas, pendientes, aprobados } = trabajoAgente(d);
  const pasos: string[] = [
    'Ejecuta `handover doctor` y aprovecha lo que esté disponible: draw.io para los diagramas de arquitectura y despliegue, Mermaid para los flujos y Chromium o adb para capturas reales. Si falta algo necesario, dime el comando para instalarlo y no lo instales sin mi aprobación.',
  ];
  if (aprobados.length) pasos.push(pasoAprobados(aprobados));
  if (abiertas.length) {
    pasos.push(`Aplica mis ${plural(abiertas.length, 'nota abierta', 'notas abiertas')}: léelas con \`handover review list --open\`, haz el cambio en el documento y cierra cada una con \`handover review resolve <id> --note "qué cambiaste"\`.`);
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
  // Lo que ya tiene su propio paso no se repite en la lista.
  const aparte = ['unresolved-marker', 'deps-noassertion', ...(abiertas.length ? ['review-open'] : [])];
  const resto = pendientes.filter((i) => !aparte.includes(i.rule));
  if (resto.length) {
    const lista = resto.slice(0, MAX).map((i) => `   - ${tituloPendiente(i)}${i.file ? ` (${i.file}${i.line ? `:${i.line}` : ''})` : ''}`);
    if (resto.length > MAX) lista.push(`   - y ${resto.length - MAX} más, que verás con \`handover check\``);
    const comprobaciones = resto.some((i) => i.rule === 'pending-verification')
      ? '\nLo que empieza por «Comprobar:» es una comprobación: hazla, o déjala como `[por verificar: …]` diciendo qué falta; no la quites reescribiendo el texto. Las preguntas concretas para mí siguen siendo preguntas.'
      : '';
    pasos.push(`Corrige lo que marcó la revisión del kit:\n${lista.join('\n')}${comprobaciones}`);
  }
  pasos.push('Compila con `handover build --all`, corre `handover check` y dime qué queda abierto. Lo que solo yo sepa, déjamelo como una pregunta que se entienda sin abrir el documento (`[por confirmar: ¿…?]`); la respondo en la interfaz.');
  pasos.push('No escribas, corrijas ni cites los documentos que están fuera de la entrega (`included: false`). Antes de empezar cada documento vuelve a leer `documents` en `handover.yaml`: puedo cambiar la lista mientras trabajas.');
  pasos.push('Puede que solo esté mirando la interfaz: lo que necesite de mí va en el paquete (un hallazgo o un `[por confirmar: ¿…?]`), no solo en el chat. No cambies el código del producto por hallazgos que no aprobé, ni entregues por mi silencio.');
  return envolver(d, `Trabaja en la entrega de ${state.product.name} v${state.product.version}`, pasos);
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
export function textoAviso(d: Pick<Datos, 'state' | 'items' | 'notas' | 'setup'> & Partial<Pick<Datos, 'hallazgos'>>): string {
  const { state } = d;
  if (!state || !sinAplicar(d)) return '';
  const { aprobados } = trabajoAgente(d);
  const pasos = [
    'Lee lo que dejé con `handover review list --open`.',
    'Aplica cada respuesta, comentario o cambio en todos los lugares donde corresponda (una misma respuesta puede servir para varios documentos) y cierra cada uno con `handover review resolve <id> --note "qué cambiaste"`.',
    ...(aprobados.length ? [pasoAprobados(aprobados)] : []),
    'No cambies el código del producto por hallazgos que no aprobé, ni escribas en documentos fuera de la entrega (`included: false`).',
    'Compila con `handover build --all`, corre `handover check` y dime qué queda abierto; lo que solo yo sepa, déjalo en el paquete como `[por confirmar: ¿…?]`.',
  ];
  return envolver(d, `Dejé cambios en la interfaz de handover para la entrega de ${state.product.name} v${state.product.version}`, pasos);
}

/** Aviso fijo al pie mientras quede algo sin aplicar: nada se envía solo. No toma el foco. */
export function AvisoAgente() {
  const datos = useDatos();
  const pendiente = sinAplicar(datos);
  if (!pendiente) return null;
  return (
    <section class="aviso-agente" aria-label="Para el agente">
      <p role="status"><strong>{pendiente.frase}</strong> No se le envía nada automáticamente.</p>
      <div>
        <span>Cuando termines de responder, avísale:</span>
        <BotonCopiar texto={textoAviso(datos)} etiqueta="Copiar aviso para el agente" />
        <span>Si ya cerraste esa conversación:</span>
        <BotonCopiar texto={textoEncargo(datos)} etiqueta="Copiar el encargo completo" clase="boton plano" />
      </div>
    </section>
  );
}

export function BotonCopiar({ texto, etiqueta, clase = 'boton sec' }: { texto: string; etiqueta: string; clase?: string }) {
  const [estado, setEstado] = useState<'' | 'ok' | 'error'>('');
  const copiar = async (): Promise<void> => {
    try {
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
  const texto = textoEncargo(datos);
  return (
    <div class="encargo">
      <div class="encargo-acciones">
        <BotonCopiar texto={texto} etiqueta="Copiar el encargo" clase={datos.trabajando ? 'boton sec' : 'boton'} />
        {datos.trabajando && <p class="ayuda aviso-ocre">El agente parece estar trabajando. Espera a que termine antes de copiarlo otra vez.</p>}
        <p class="ayuda">Es el único encargo: el mismo en todas las pantallas, y se actualiza solo. Pégalo en una sola ventana de Claude Code abierta en la carpeta del repositorio. Cuando termine, vuelve aquí, responde las preguntas nuevas y cópialo otra vez para la siguiente vuelta, en una conversación nueva.</p>
      </div>
      <details open={abierto}>
        <summary>Ver el encargo</summary>
        <pre tabIndex={0} aria-label="Texto del encargo">{texto}</pre>
      </details>
    </div>
  );
}
