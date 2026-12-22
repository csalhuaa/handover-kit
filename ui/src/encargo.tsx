import { useState } from 'preact/hooks';
import { useDatos, type Datos } from './datos';
import { plural } from './format';
import { Icono } from './iconos';

const MAX = 12;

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
  const pasos: string[] = [];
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
  const resto = pendientes.filter((i) => i.rule !== 'unresolved-marker');
  if (resto.length) {
    const lista = resto.slice(0, MAX).map((i) => `   - ${i.title}${i.file ? ` (${i.file}${i.line ? `:${i.line}` : ''})` : ''}`);
    if (resto.length > MAX) lista.push(`   - y ${resto.length - MAX} más, que verás con \`handover check\``);
    pasos.push(`Corrige lo que marcó la revisión del kit:\n${lista.join('\n')}`);
  }
  pasos.push('Compila con `handover build --all`, corre `handover check` y dime qué queda abierto. Lo que solo yo sepa, déjamelo como una pregunta que se entienda sin abrir el documento (`[por confirmar: ¿…?]`); la respondo en la interfaz.');
  return `Trabaja en la entrega de ${state.product.name} v${state.product.version}, en \`${setup?.packageDir ?? 'docs/handover'}\`, con la skill \`entrega\`.\n\n${pasos.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n`;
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
        <p class="ayuda">Pégalo en Claude Code, abierto en la carpeta del repositorio. Lo que el agente cambie aparece aquí solo.</p>
      </div>
      <details open={abierto}>
        <summary>Ver el encargo</summary>
        <pre tabIndex={0} aria-label="Texto del encargo">{texto}</pre>
      </details>
    </div>
  );
}
