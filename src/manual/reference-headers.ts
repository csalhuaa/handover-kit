import path from 'node:path';
import JSZip from 'jszip';

/**
 * Copies the headers and footers of a client's reference .docx/.dotx into the generated document.
 * The `docx` library cannot import raw header XML, so this runs as a post-processing step on the zip.
 */

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const HEADER_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';
const FOOTER_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml';
const MEDIA_CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
  tif: 'image/tiff',
  tiff: 'image/tiff',
};
const MAX_PART_BYTES = 20 * 1024 * 1024;

export type HeaderFooterType = 'default' | 'first' | 'even';

export interface ReferenceHeaderRef {
  kind: 'header' | 'footer';
  type: HeaderFooterType;
  /** Part name inside the generated package, relative to word/ (for example `refheader1.xml`). */
  part: string;
}

export interface ReferenceHeaderParts {
  refs: ReferenceHeaderRef[];
  /** The reference's final section has `<w:titlePg/>` (different first page). */
  titlePg: boolean;
  /** The reference's settings enable different odd and even headers. */
  evenAndOdd: boolean;
  /** Files to add to the generated package: zip path -> bytes. */
  files: Map<string, Uint8Array>;
  /** Content types for added media files, keyed by lower-case extension. */
  mediaTypes: Map<string, string>;
}

function parseAttr(tag: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = tag.match(new RegExp(`(?:\\s|^)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2]) : undefined;
}

function resolveTarget(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.replace(/^\/+/, '');
  return path.posix.normalize(path.posix.join(baseDir, target));
}

async function readText(zip: JSZip, name: string): Promise<string | undefined> {
  const file = zip.file(name);
  if (!file) return undefined;
  return (await file.async('string')).replace(/^\uFEFF/, '');
}

async function readBytes(zip: JSZip, name: string): Promise<Uint8Array | undefined> {
  const file = zip.file(name);
  if (!file) return undefined;
  const bytes = await file.async('uint8array');
  if (bytes.length > MAX_PART_BYTES) {
    throw new Error(`${name} is too large`);
  }
  return bytes;
}

function parseRels(xml: string): Array<{ id: string; type: string; target: string; external: boolean; tag: string }> {
  const out: Array<{ id: string; type: string; target: string; external: boolean; tag: string }> = [];
  for (const m of xml.matchAll(/<Relationship\b[^>]*\/?>/g)) {
    const tag = m[0];
    const id = parseAttr(tag, 'Id');
    const type = parseAttr(tag, 'Type');
    const target = parseAttr(tag, 'Target');
    if (!id || !type || target === undefined) continue;
    out.push({
      id,
      type,
      target,
      external: (parseAttr(tag, 'TargetMode') ?? '').toLowerCase() === 'external',
      tag,
    });
  }
  return out;
}

/**
 * Reads the default / first-page / even header and footer parts referenced by the last section of the
 * reference document, together with their relationships and media. Returns undefined when it has none.
 */
export async function extractReferenceHeaders(
  referenceBuffer: Buffer,
): Promise<ReferenceHeaderParts | undefined> {
  const zip = await JSZip.loadAsync(referenceBuffer);
  const documentXml = await readText(zip, 'word/document.xml');
  const relsXml = await readText(zip, 'word/_rels/document.xml.rels');
  if (!documentXml || !relsXml) return undefined;

  const sectMatches = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length === 0) return undefined;
  const sectPr = sectMatches[sectMatches.length - 1][0];
  const titlePgMatch = sectPr.match(/<w:titlePg\b[^>]*\/?>/);
  const titlePg = titlePgMatch
    ? !['0', 'false', 'off'].includes((parseAttr(titlePgMatch[0], 'w:val') ?? '1').toLowerCase())
    : false;

  const rels = new Map(parseRels(relsXml).map((r) => [r.id, r]));
  const settingsXml = await readText(zip, 'word/settings.xml');
  const evenMatch = settingsXml?.match(/<w:evenAndOddHeaders\b[^>]*\/?>/);
  const evenAndOdd = evenMatch
    ? !['0', 'false', 'off'].includes((parseAttr(evenMatch[0], 'w:val') ?? '1').toLowerCase())
    : false;

  const files = new Map<string, Uint8Array>();
  const mediaTypes = new Map<string, string>();
  const refs: ReferenceHeaderRef[] = [];
  const copied = new Map<string, string>(); // source part path -> new part name
  let counter = 0;
  let mediaCounter = 0;

  for (const m of sectPr.matchAll(/<w:(header|footer)Reference\b[^>]*\/?>/g)) {
    const kind = m[1] as 'header' | 'footer';
    const type = (parseAttr(m[0], 'w:type') ?? 'default') as HeaderFooterType;
    const rid = parseAttr(m[0], 'r:id');
    if (!rid || !['default', 'first', 'even'].includes(type)) continue;
    const rel = rels.get(rid);
    if (!rel || rel.external) continue;
    const source = resolveTarget('word', rel.target);

    let part = copied.get(source);
    if (!part) {
      const bytes = await readBytes(zip, source);
      if (!bytes) continue;
      counter += 1;
      part = `ref${kind}${counter}.xml`;
      copied.set(source, part);
      files.set(`word/${part}`, bytes);

      const sourceDir = path.posix.dirname(source);
      const sourceRelsPath = `${sourceDir}/_rels/${path.posix.basename(source)}.rels`;
      const partRelsXml = await readText(zip, sourceRelsPath);
      if (partRelsXml) {
        let rewritten = partRelsXml;
        for (const prel of parseRels(partRelsXml)) {
          if (prel.external) continue;
          const mediaSource = resolveTarget(sourceDir, prel.target);
          const mediaBytes = await readBytes(zip, mediaSource);
          if (!mediaBytes) continue;
          mediaCounter += 1;
          const ext = path.posix.extname(mediaSource).slice(1).toLowerCase();
          const mediaName = `media/refhdr${mediaCounter}${ext ? `.${ext}` : ''}`;
          files.set(`word/${mediaName}`, mediaBytes);
          if (ext && MEDIA_CONTENT_TYPES[ext]) mediaTypes.set(ext, MEDIA_CONTENT_TYPES[ext]);
          const newTag = prel.tag.replace(/(\sTarget\s*=\s*)("[^"]*"|'[^']*')/, `$1"${mediaName}"`);
          rewritten = rewritten.replace(prel.tag, newTag);
        }
        files.set(`word/_rels/${part}.rels`, new TextEncoder().encode(rewritten));
      }
    }
    refs.push({ kind, type, part });
  }

  if (refs.length === 0) return undefined;
  return { refs, titlePg, evenAndOdd, files, mediaTypes };
}

function refElements(
  parts: ReferenceHeaderParts,
  ridByPart: Map<string, string>,
  types: HeaderFooterType[],
  kinds: Array<'header' | 'footer'>,
): string {
  return parts.refs
    .filter((r) => types.includes(r.type) && kinds.includes(r.kind))
    .map((r) => `<w:${r.kind}Reference w:type="${r.type}" r:id="${ridByPart.get(r.part)}"/>`)
    .join('');
}

function stripReferences(sectPr: string, kinds: Array<'header' | 'footer'>): string {
  let out = sectPr;
  for (const kind of kinds) {
    out = out.replace(new RegExp(`<w:${kind}Reference\\b[^>]*\\/>`, 'g'), '');
  }
  return out;
}

function insertReferences(sectPr: string, elements: string): string {
  if (!elements) return sectPr;
  return sectPr.replace(/^(<w:sectPr\b[^>]*>)/, `$1${elements}`);
}

function addTitlePg(sectPr: string): string {
  if (/<w:titlePg\b/.test(sectPr)) return sectPr;
  const anchor = sectPr.search(/<w:(textDirection|bidi|rtlGutter|docGrid|printerSettings)\b/);
  if (anchor >= 0) return `${sectPr.slice(0, anchor)}<w:titlePg/>${sectPr.slice(anchor)}`;
  return sectPr.replace(/<\/w:sectPr>$/, '<w:titlePg/></w:sectPr>');
}

/**
 * Applies the reference headers and footers to a document generated by `docx`: the first section (cover)
 * and the last section (body). Kinds the reference does not define (for example only a footer) keep the
 * generated header or footer.
 */
export async function applyReferenceHeaders(
  docxBuffer: Buffer,
  parts: ReferenceHeaderParts,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(docxBuffer);
  const documentXml = await readText(zip, 'word/document.xml');
  const relsXml = await readText(zip, 'word/_rels/document.xml.rels');
  const typesXml = await readText(zip, '[Content_Types].xml');
  if (!documentXml || !relsXml || !typesXml) return docxBuffer;

  for (const [name, bytes] of parts.files) {
    zip.file(name, bytes);
  }

  // Relationships from document.xml to the copied parts.
  const usedIds = new Set(parseRels(relsXml).map((r) => r.id));
  let nextId = 1;
  const ridByPart = new Map<string, string>();
  let newRels = '';
  const partKinds = new Map<string, 'header' | 'footer'>();
  for (const ref of parts.refs) partKinds.set(ref.part, ref.kind);
  for (const [part, kind] of partKinds) {
    while (usedIds.has(`rIdRef${nextId}`)) nextId += 1;
    const id = `rIdRef${nextId}`;
    usedIds.add(id);
    ridByPart.set(part, id);
    newRels += `<Relationship Id="${id}" Type="${REL_NS}/${kind}" Target="${part}"/>`;
  }
  zip.file(
    'word/_rels/document.xml.rels',
    relsXml.replace('</Relationships>', `${newRels}</Relationships>`),
  );

  // Content types.
  let overrides = '';
  for (const [part, kind] of partKinds) {
    overrides += `<Override ContentType="${kind === 'header' ? HEADER_CT : FOOTER_CT}" PartName="/word/${part}"/>`;
  }
  let defaults = '';
  for (const [ext, ct] of parts.mediaTypes) {
    if (!new RegExp(`<Default\\b[^>]*Extension="${ext}"`, 'i').test(typesXml)) {
      defaults += `<Default ContentType="${ct}" Extension="${ext}"/>`;
    }
  }
  zip.file(
    '[Content_Types].xml',
    typesXml.replace(/(<Types\b[^>]*>)/, `$1${defaults}`).replace('</Types>', `${overrides}</Types>`),
  );

  // Section properties: first section = cover, last section = body.
  const sections = [...documentXml.matchAll(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g)];
  let patched = documentXml;
  const replacements: Array<{ from: string; to: string; index: number }> = [];
  const bodyTypes: HeaderFooterType[] = parts.evenAndOdd ? ['default', 'even'] : ['default'];
  const hasKind = (kind: 'header' | 'footer', types: HeaderFooterType[]) =>
    parts.refs.some((r) => r.kind === kind && types.includes(r.type));

  const last = sections[sections.length - 1];
  if (last) {
    const kinds = (['header', 'footer'] as const).filter((k) => hasKind(k, ['default']));
    if (kinds.length > 0) {
      let next = stripReferences(last[0], [...kinds]);
      next = insertReferences(next, refElements(parts, ridByPart, bodyTypes, [...kinds]));
      replacements.push({ from: last[0], to: next, index: last.index ?? 0 });
    }
  }
  const first = sections.length > 1 ? sections[0] : undefined;
  if (first && parts.titlePg) {
    let next = addTitlePg(first[0]);
    next = insertReferences(next, refElements(parts, ridByPart, ['first'], ['header', 'footer']));
    replacements.push({ from: first[0], to: next, index: first.index ?? 0 });
  }
  replacements.sort((a, b) => b.index - a.index);
  for (const r of replacements) {
    patched = patched.slice(0, r.index) + r.to + patched.slice(r.index + r.from.length);
  }
  zip.file('word/document.xml', patched);

  if (parts.evenAndOdd && parts.refs.some((r) => r.type === 'even')) {
    const settingsXml = await readText(zip, 'word/settings.xml');
    if (settingsXml) {
      const next = /<w:evenAndOddHeaders\b[^>]*\/?>/.test(settingsXml)
        ? settingsXml.replace(/<w:evenAndOddHeaders\b[^>]*\/?>/, '<w:evenAndOddHeaders/>')
        : settingsXml.replace(/(<w:updateFields\b|<w:compat\b|<\/w:settings>)/, '<w:evenAndOddHeaders/>$1');
      zip.file('word/settings.xml', next);
    }
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
