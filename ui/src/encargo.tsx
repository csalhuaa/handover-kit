import { useState } from 'preact/hooks';
import { useDatos, type Datos } from './datos';
import { plural, tituloPendiente } from './format';
import { Icono } from './iconos';

const MAX = 12;
/** Las órdenes del kit, también las que llegan dentro de un aviso; no toca `docs/handover` ni `handover.yaml`. */
const COMANDO = /(?<![\w./\\-])handover (?=(?:build|check|context|diagrams|doctor|extract|guide|init|lint|new|package|recapture|results|review|set-commit|status|sync|test|ui)\b)/g;

/** Lo que el agente tiene por hacer, contado para mostrarlo junto al botón. */
export function trabajoAgente({ state, items, notas }: Pick<Datos, 'state' | 'items' | 'notas'>) {
  return {
    sinEscribir: state?.folios.filter((f) => f.content === 'template') ?? [],
    abiertas: notas.filter((n) => n.status === 'open'),
    pendientes: items.filter((i) => i.owner === 'agent'),
  };
}

/** El encargo que se pega en Claude Code (u otro agente con las skills del kit). */
export function textoEncargo(d: Pick<Datos, 'state' | 'items' | 'notas' | 'setup'>): string {
  const { state, setup } = d;
  if (!state) return '';
  const { sinEscribir, abiertas, pendientes } = trabajoAgente(d);
  const pasos: string[] = [
    'Ejecuta `handover doctor` y aprovecha lo que esté disponible: draw.io para los diagramas de arquitectura y despliegue, Mermaid para los flujos y Chromium o adb para capturas reales. Si falta algo necesario, dime el comando para instalarlo y no lo instales sin mi aprobación.',
  ];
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
  const kit = setup?.kit;
  const comando = kit?.command ?? 'handover';
  // Sin las skills instaladas, el agente las lee de la carpeta del kit.
  const skills = kit?.skillsDir
    ? ` Si no la tienes disponible, antes de empezar lee \`${kit.skillsDir}/entrega/SKILL.md\` y la skill de cada documento, en \`${kit.skillsDir}/<tipo de documento>/SKILL.md\`.`
    : '';
  const instalado = comando === 'handover' ? '' : `\n\nEl comando \`handover\` no está instalado: donde las skills o las guías escriban \`handover\`, ejecuta \`${comando}\`.`;
  const lista = pasos.map((p, i) => `${i + 1}. ${p}`).join('\n').replace(COMANDO, () => `${comando} `);
  return `Trabaja en la entrega de ${state.product.name} v${state.product.version}, en \`${setup?.packageDir ?? 'docs/handover'}\`, con la skill \`entrega\`.${skills}${instalado}\n\n${lista}\n`;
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
        <BotonCopiar texto={texto} etiqueta="Copiar el encargo" clase="boton" />
        <p class="ayuda">Es el único encargo: el mismo en todas las pantallas, y se actualiza solo. Pégalo en una sola ventana de Claude Code abierta en la carpeta del repositorio. Cuando termine, vuelve aquí, responde las preguntas nuevas y cópialo otra vez para la siguiente vuelta, en una conversación nueva.</p>
      </div>
      <details open={abierto}>
        <summary>Ver el encargo</summary>
        <pre tabIndex={0} aria-label="Texto del encargo">{texto}</pre>
      </details>
    </div>
  );
}
