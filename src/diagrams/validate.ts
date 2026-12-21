import fs from 'node:fs';
import { PNG } from 'pngjs';

/** A diagram that cannot be rendered correctly because of its source or its output (message already localized). */
export class DiagramProblemError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiagramProblemError';
  }
}

export interface XmlProblem {
  line: number;
  column: number;
  message: string;
}

const XML_MESSAGES = {
  es: {
    entity: () => 'referencia de entidad no válida (use &amp; para "&")',
    afterRoot: () => 'contenido después del elemento raíz',
    beforeRoot: () => 'texto antes del elemento raíz',
    comment: () => 'comentario sin cerrar',
    cdata: () => 'CDATA sin cerrar',
    pi: () => 'instrucción de procesamiento sin cerrar',
    decl: () => 'declaración sin cerrar',
    closeMalformed: () => 'etiqueta de cierre mal formada',
    closeOrphan: (n: string) => `etiqueta de cierre </${n}> sin etiqueta de apertura`,
    closeMismatch: (open: string, where: string, found: string) => `se esperaba </${open}> (abierta en ${where}) y se encontró </${found}>`,
    lt: () => '"<" sin nombre de etiqueta (use &lt; para un "<" literal)',
    multiRoot: () => 'más de un elemento raíz',
    unclosedTag: (n: string) => `la etiqueta <${n}> no se cierra`,
    attrSpace: () => 'falta un espacio entre atributos o el atributo no es válido',
    attrName: () => 'nombre de atributo no válido',
    attrDup: (a: string) => `atributo "${a}" repetido`,
    attrNoValue: (a: string) => `el atributo "${a}" no tiene valor`,
    attrQuote: (a: string) => `el valor del atributo "${a}" debe ir entre comillas`,
    attrUnclosed: (a: string) => `el valor del atributo "${a}" no se cierra`,
    attrLt: (a: string) => `"<" sin escapar dentro del atributo "${a}" (use &lt;; en draw.io un salto de línea dentro de value es &lt;br&gt;)`,
    attrEntity: (a: string) => `referencia de entidad no válida en el atributo "${a}" (use &amp; para "&")`,
    noRoot: () => 'el documento no tiene elemento raíz',
  },
  en: {
    entity: () => 'invalid entity reference (use &amp; for "&")',
    afterRoot: () => 'content after the root element',
    beforeRoot: () => 'text before the root element',
    comment: () => 'unterminated comment',
    cdata: () => 'unterminated CDATA',
    pi: () => 'unterminated processing instruction',
    decl: () => 'unterminated declaration',
    closeMalformed: () => 'malformed closing tag',
    closeOrphan: (n: string) => `closing tag </${n}> without an opening tag`,
    closeMismatch: (open: string, where: string, found: string) => `expected </${open}> (opened at ${where}) but found </${found}>`,
    lt: () => '"<" without a tag name (use &lt; for a literal "<")',
    multiRoot: () => 'more than one root element',
    unclosedTag: (n: string) => `tag <${n}> is not closed`,
    attrSpace: () => 'missing space between attributes or invalid attribute',
    attrName: () => 'invalid attribute name',
    attrDup: (a: string) => `duplicate attribute "${a}"`,
    attrNoValue: (a: string) => `attribute "${a}" has no value`,
    attrQuote: (a: string) => `the value of attribute "${a}" must be quoted`,
    attrUnclosed: (a: string) => `the value of attribute "${a}" is not closed`,
    attrLt: (a: string) => `unescaped "<" inside attribute "${a}" (use &lt;; in draw.io a line break inside value is &lt;br&gt;)`,
    attrEntity: (a: string) => `invalid entity reference in attribute "${a}" (use &amp; for "&")`,
    noRoot: () => 'the document has no root element',
  },
};

const NAME_START = /[A-Za-z_:\u00C0-\uFFFF]/;
const NAME_CHAR = /[A-Za-z0-9_:.\-\u00B7\u00C0-\uFFFF]/;
const ENTITY = /^&(?:#\d+|#x[0-9a-fA-F]+|amp|lt|gt|quot|apos);/;

/**
 * Minimal well-formedness check of an XML document (nesting, quoted attributes, no raw `<` inside an
 * attribute value, valid entities). Enough to catch what makes draw.io render an almost empty image,
 * with the line and column of the first problem. Returns null when the document is well-formed.
 */
export function checkXmlWellFormed(text: string, locale: 'es' | 'en' = 'es'): XmlProblem | null {
  const src = text.replace(/^\uFEFF/, '');
  let i = 0;
  const stack: Array<{ name: string; line: number; column: number }> = [];
  let rootClosed = false;
  const fail = (key: keyof typeof XML_MESSAGES.es, at = i, ...args: string[]): XmlProblem => {
    let l = 1;
    let c = 1;
    for (let k = 0; k < at && k < src.length; k++) {
      if (src[k] === '\n') {
        l++;
        c = 1;
      } else c++;
    }
    return { line: l, column: c, message: (XML_MESSAGES[locale][key] as (...a: string[]) => string)(...args) };
  };
  const readName = (): string => {
    const start = i;
    if (i < src.length && NAME_START.test(src[i])) {
      i++;
      while (i < src.length && NAME_CHAR.test(src[i])) i++;
    }
    return src.slice(start, i);
  };
  const skipWs = (): void => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };

  while (i < src.length) {
    if (src[i] !== '<') {
      const amp = src[i] === '&';
      if (amp && !ENTITY.test(src.slice(i, i + 12))) return fail('entity');
      if (stack.length === 0 && !/\s/.test(src[i])) return fail(rootClosed ? 'afterRoot' : 'beforeRoot');
      i++;
      continue;
    }
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) return fail('comment');
      i = end + 3;
    } else if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i + 9);
      if (end < 0) return fail('cdata');
      i = end + 3;
    } else if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      if (end < 0) return fail('pi');
      i = end + 2;
    } else if (src.startsWith('<!', i)) {
      const end = src.indexOf('>', i + 2);
      if (end < 0) return fail('decl');
      i = end + 1;
    } else if (src.startsWith('</', i)) {
      const at = i;
      i += 2;
      const name = readName();
      skipWs();
      if (!name || src[i] !== '>') return fail('closeMalformed', at);
      const open = stack.pop();
      if (!open) return fail('closeOrphan', at, name);
      if (open.name !== name) return fail('closeMismatch', at, open.name, `${open.line}:${open.column}`, name);
      i++;
      if (stack.length === 0) rootClosed = true;
    } else {
      const at = i;
      i++;
      const name = readName();
      if (!name) return fail('lt', at);
      if (stack.length === 0 && rootClosed) return fail('multiRoot', at);
      const seen = new Set<string>();
      let selfClosed = false;
      for (;;) {
        const hadWs = /\s/.test(src[i] ?? '');
        skipWs();
        if (i >= src.length) return fail('unclosedTag', at, name);
        if (src[i] === '>') {
          i++;
          break;
        }
        if (src[i] === '/' && src[i + 1] === '>') {
          selfClosed = true;
          i += 2;
          break;
        }
        if (!hadWs) return fail('attrSpace');
        const attr = readName();
        if (!attr) return fail('attrName');
        if (seen.has(attr)) return fail('attrDup', i, attr);
        seen.add(attr);
        skipWs();
        if (src[i] !== '=') return fail('attrNoValue', i, attr);
        i++;
        skipWs();
        const quote = src[i];
        if (quote !== '"' && quote !== "'") return fail('attrQuote', i, attr);
        i++;
        for (;;) {
          if (i >= src.length) return fail('attrUnclosed', i, attr);
          const ch = src[i];
          if (ch === quote) {
            i++;
            break;
          }
          if (ch === '<') return fail('attrLt', i, attr);
          if (ch === '&' && !ENTITY.test(src.slice(i, i + 12))) return fail('attrEntity', i, attr);
          i++;
        }
      }
      if (!selfClosed) {
        const pos = fail('beforeRoot', at);
        stack.push({ name, line: pos.line, column: pos.column });
      } else if (stack.length === 0) rootClosed = true;
    }
  }
  if (stack.length > 0) {
    const open = stack[stack.length - 1];
    return { line: open.line, column: open.column, message: XML_MESSAGES[locale].unclosedTag(open.name) };
  }
  if (!rootClosed) return { line: 1, column: 1, message: XML_MESSAGES[locale].noRoot() };
  return null;
}

/** Shape of an image: share of the most frequent colour (0..1) and its size; null when it cannot be decoded. */
export function pngDominantShare(file: string): { share: number; width: number; height: number } | null {
  let png: PNG;
  try {
    png = PNG.sync.read(fs.readFileSync(file));
  } catch {
    return null;
  }
  const { width, height, data } = png;
  const counts = new Map<number, number>();
  for (let p = 0; p + 3 < data.length; p += 4) {
    // Fully transparent pixels all count as the same colour.
    const key = data[p + 3] === 0 ? 0 : ((data[p] << 24) | (data[p + 1] << 16) | (data[p + 2] << 8) | data[p + 3]) >>> 0 || 1;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let max = 0;
  for (const n of counts.values()) if (n > max) max = n;
  const total = width * height;
  return { share: total > 0 ? max / total : 1, width, height };
}

/** Images smaller than this are test stubs or icons, not diagrams. */
const BLANK_MIN_PIXELS = 1600;
const BLANK_SHARE = 0.995;

/** True when a rendered diagram is essentially one colour (an empty page). */
export function isBlankPng(file: string): boolean {
  const info = pngDominantShare(file);
  if (!info || info.width * info.height < BLANK_MIN_PIXELS) return false;
  return info.share > BLANK_SHARE;
}
