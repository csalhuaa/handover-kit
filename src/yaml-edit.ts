/**
 * Writes one value of a YAML file by replacing only its lines, so comments, alignment and line endings of the rest
 * stay as they were. A list item is addressed by its index; the index after the last one appends.
 */
import YAML, { isMap, isPair, isScalar, isSeq } from 'yaml';

type Path = Array<string | number>;

/** Offset after the last value of a node: block collections have ranges that reach into the following lines. */
function lastOffset(node: unknown): number {
  if (isPair(node)) return Math.max(lastOffset(node.key), lastOffset(node.value));
  if ((isMap(node) || isSeq(node)) && !node.flow && node.items.length) return Math.max(...node.items.map(lastOffset));
  return (node as { range?: [number, number, number] } | null)?.range?.[1] ?? 0;
}

const lineStart = (content: string, offset: number): number => content.lastIndexOf('\n', offset) + 1;
const lineEnd = (content: string, offset: number): number => {
  const trimmed = content.slice(0, offset).trimEnd().length;
  const newline = content.indexOf('\n', trimmed);
  return newline < 0 ? content.length : newline + 1;
};

function render(value: unknown, indent: number, eol: string): string {
  const text = new YAML.Document(value).toString({ lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' });
  return text
    .replace(/\n$/, '')
    .split('\n')
    .map((l) => `${' '.repeat(indent)}${l}`)
    .join(eol) + eol;
}

/** Splices `block` over [start, end), keeping a comment that followed the replaced first line. */
function splice(content: string, start: number, end: number, block: string, eol: string): string {
  const first = content.slice(start, end).split('\n')[0];
  const comment = /\s(#[^"']*?)\r?$/.exec(first)?.[1];
  const next = comment ? block.replace(eol, `  ${comment}${eol}`) : block;
  const head = content.slice(0, start);
  return `${head}${head && !head.endsWith('\n') ? eol : ''}${next}${content.slice(end)}`;
}

function viaDocument(content: string, path: Path, value: unknown): string {
  const doc = YAML.parseDocument(content);
  if (value === undefined) doc.deleteIn(path);
  else doc.setIn(path, doc.createNode(value));
  const text = doc.toString({ lineWidth: 0 });
  return content.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text;
}

/** `value` undefined removes the key or item. */
export function setYaml(content: string, path: Path, value: unknown): string {
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const doc = YAML.parseDocument(content);
  const parentPath = path.slice(0, -1);
  const key = path[path.length - 1];
  const parent = parentPath.length ? doc.getIn(parentPath, true) : doc.contents;

  // Removing the only entry would leave `key:` with no value, which no schema accepts.
  if (value === undefined && parentPath.length > 1 && (isMap(parent) || isSeq(parent)) && parent.items.length === 1) {
    return setYaml(content, parentPath, isSeq(parent) ? [] : undefined);
  }

  if (isMap(parent) && !parent.flow) {
    const pair = parent.items.find((i) => isScalar(i.key) && i.key.value === key);
    if (pair && isScalar(pair.key) && pair.key.range) {
      const keyAt = pair.key.range[0];
      const start = lineStart(content, keyAt);
      const indent = keyAt - start;
      // A key on the line of a list dash ("- name: x") has no line of its own.
      if (content.slice(start, keyAt).trim()) return viaDocument(content, path, value);
      const end = lineEnd(content, lastOffset(pair));
      return splice(content, start, end, value === undefined ? '' : render({ [key]: value }, indent, eol), eol);
    }
    if (value === undefined) return content;
    const firstKey = parent.items[0]?.key;
    const indent = isScalar(firstKey) && firstKey.range ? firstKey.range[0] - lineStart(content, firstKey.range[0]) : 0;
    const at = lineEnd(content, lastOffset(parent));
    return splice(content, at, at, render({ [key]: value }, indent, eol), eol);
  }

  if (isSeq(parent) && !parent.flow && typeof key === 'number' && parent.items.length) {
    const item = parent.items[Math.min(key, parent.items.length - 1)] as { range?: [number, number, number] };
    const start = lineStart(content, item.range![0]);
    const indent = content.slice(start).search(/\S/);
    const block = value === undefined ? '' : render([value], indent, eol);
    if (key >= parent.items.length) {
      const at = lineEnd(content, lastOffset(parent));
      return splice(content, at, at, block, eol);
    }
    return splice(content, start, lineEnd(content, lastOffset(item)), block, eol);
  }

  if (!parentPath.length) return viaDocument(content, path, value);
  if (value === undefined) return content;
  // The parent is missing, empty or written in one line: it is rewritten whole.
  if (isSeq(parent)) {
    const items = (parent.toJSON() as unknown[]).slice();
    items[key as number] = value;
    return setYaml(content, parentPath, items);
  }
  if (isMap(parent)) return setYaml(content, parentPath, { ...(parent.toJSON() as object), [key]: value });
  return setYaml(content, parentPath, typeof key === 'number' ? [value] : { [key]: value });
}
