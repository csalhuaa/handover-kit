import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import YAML, { isMap, isScalar } from 'yaml';
import { z } from 'zod';
import { getStrings } from '../../i18n.js';
import { createManifestSchema, type LoadedPackage } from '../../manifest.js';
import { normalizeEtag } from '../../review.js';
import { setYaml } from '../../yaml-edit.js';
import { looksLikeCredential } from './plan.js';
import type { ApiError, DeliveryKey, DeliveryResponse } from '../contract.js';

/** The only fields of handover.yaml the interface writes, all under `delivery`, with the placeholder of the template. */
const PLACEHOLDERS: Record<DeliveryKey, string> = {
  codePrefix: '<PREFIJO>',
  'product.name': '<Nombre del sistema>',
  'product.version': '<1.0>',
  'client.organization': '<Nombre de la organización>',
  'client.taxId': '<Identificador fiscal>',
  'client.address': '<Domicilio legal>',
  'client.representative.name': '<Nombre del representante>',
  'client.representative.role': '<Cargo>',
  'approver.name': '<Nombre de quien aprueba>',
  'approver.role': '<Cargo>',
  'provider.name': '<Equipo de entrega>',
  'dates.delivery': '<AAAA-MM-DD>',
  'dates.signature': '<AAAA-MM-DD>',
};

export const DELIVERY_KEYS = Object.keys(PLACEHOLDERS) as DeliveryKey[];

/** Fields the manifest can do without. */
const OPTIONAL: ReadonlySet<DeliveryKey> = new Set([
  'client.taxId',
  'client.address',
  'client.representative.name',
  'client.representative.role',
  'approver.name',
  'approver.role',
  'dates.signature',
]);

/** Data an internal delivery has no use for; whatever the file already says stays untouched. */
const CLIENT_ONLY = /^(client\.|approver\.|dates\.signature$)/;

export interface DeliveryHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

/** The form's name for a field of handover.yaml; a field the form does not cover keeps its path. */
export const formField = (field: string): string => {
  const key = field.replace(/^delivery\./, '');
  return Object.hasOwn(PLACEHOLDERS, key) ? key : field;
};

const pathOf = (key: DeliveryKey): string[] => ['delivery', ...key.split('.')];
const isPlaceholder = (value: string): boolean => /<[^<>]*>|\[(?:por |TBD|TODO)/i.test(value);

function read(configPath: string): { content: string; etag: string } {
  const buf = fs.readFileSync(configPath);
  return { content: buf.toString('utf8'), etag: createHash('sha256').update(buf).digest('hex') };
}

const declaredAbsent = (doc: YAML.Document): string[] => ((doc.toJS() as { delivery?: { notApplicable?: string[] } })?.delivery?.notApplicable ?? []);

function responseOf(content: string, etag: string): DeliveryResponse {
  const doc = YAML.parseDocument(content);
  const notApplicable = declaredAbsent(doc);
  const internal = doc.getIn(['delivery', 'internal']) === true;
  return {
    etag,
    fields: DELIVERY_KEYS.filter((key) => !internal || !CLIENT_ONLY.test(key)).map((key) => {
      const raw = doc.getIn(pathOf(key));
      const text = raw === undefined || raw === null ? '' : String(raw);
      const no = !text && notApplicable.includes(key);
      // Optional and simply absent is not an answer: only «No aplica» is. The blank signature line needs none.
      const missing = isPlaceholder(text) || (!text && !no && OPTIONAL.has(key) && key !== 'dates.signature');
      return { key, value: isPlaceholder(text) || !text ? null : text, missing, ...(no ? { notApplicable: true } : {}) };
    }),
  };
}

export function getDeliveryResponse(pkg: LoadedPackage): DeliveryHttpResult {
  const { content, etag } = read(pkg.configPath);
  return { status: 200, etag, body: responseOf(content, etag) };
}

const updateSchema = z
  .object({ values: z.partialRecord(z.enum(DELIVERY_KEYS as [DeliveryKey, ...DeliveryKey[]]), z.string().max(200).nullable()).default({}), notApplicable: z.array(z.enum(DELIVERY_KEYS as [DeliveryKey, ...DeliveryKey[]])).optional() })
  .strict();

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Writes the values over the existing scalars of the file, so comments, alignment and line endings stay as they were.
 * Only a field that is not in the file yet goes through the yaml document API.
 */
function writeValues(content: string, values: Array<[DeliveryKey, string]>): string {
  const doc = YAML.parseDocument(content);
  const spans: Array<{ start: number; end: number; text: string }> = [];
  const added: Array<[DeliveryKey, string]> = [];
  for (const [key, value] of values) {
    const node = doc.getIn(pathOf(key), true);
    if (isScalar(node) && node.range && node.range[1] > node.range[0]) {
      spans.push({ start: node.range[0], end: node.range[1], text: JSON.stringify(value) });
    } else {
      added.push([key, value]);
    }
  }
  let next = content;
  for (const span of spans.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, span.start) + span.text + next.slice(span.end);
  }
  if (added.length === 0) return next;
  const extended = YAML.parseDocument(next);
  for (const [key, value] of added) {
    const scalar = extended.createNode(value) as YAML.Scalar;
    scalar.type = 'QUOTE_DOUBLE';
    extended.setIn(pathOf(key), scalar);
    // A new representative or approver needs a name to be a valid manifest.
    const name = [...pathOf(key).slice(0, -1), 'name'];
    if (key.endsWith('.role') && !extended.hasIn(name)) extended.setIn(name, PLACEHOLDERS[key.replace(/role$/, 'name') as DeliveryKey]);
  }
  const text = extended.toString({ lineWidth: 0 });
  return content.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text;
}

/** Takes a key out by cutting its lines, so the rest of the file stays as it was. */
function removeKey(content: string, path: string[]): string {
  const doc = YAML.parseDocument(content);
  const parent = doc.getIn(path.slice(0, -1), true);
  if (!isMap(parent)) return content;
  const pair = parent.items.find((i) => isScalar(i.key) && i.key.value === path[path.length - 1]);
  if (!pair || !isScalar(pair.key) || !pair.key.range) return content;
  const start = content.lastIndexOf('\n', pair.key.range[0]) + 1;
  if (parent.flow || content.slice(start, pair.key.range[0]).trim()) {
    // `{name: x, role: y}` has no lines of its own to cut.
    doc.deleteIn(path);
    const text = doc.toString({ lineWidth: 0 });
    return content.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text;
  }
  const value = pair.value as { range?: [number, number, number] } | null;
  const last = content.slice(0, value?.range?.[1] ?? pair.key.range[1]).trimEnd().length;
  const newline = content.indexOf('\n', last);
  return content.slice(0, start) + (newline < 0 ? '' : content.slice(newline + 1));
}

export function patchDeliveryResponse(options: { pkg: LoadedPackage; payload: unknown; ifMatchHeader: string | undefined }): DeliveryHttpResult {
  const { pkg, payload, ifMatchHeader } = options;
  const s = getStrings(pkg.config.locale).ui.deliveryData;
  const fail = (details: string): DeliveryHttpResult => ({ status: 400, body: { error: s.invalid(details) } satisfies ApiError });
  const { content, etag } = read(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: s.conflict, current: responseOf(content, etag), etag } satisfies ApiError };
  }
  const parsed = updateSchema.safeParse(payload);
  if (!parsed.success) return fail(parsed.error.issues.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; '));

  const doc = YAML.parseDocument(content);
  const values: Array<[DeliveryKey, string]> = [];
  for (const [key, raw] of Object.entries(parsed.data.values) as Array<[DeliveryKey, string | null | undefined]>) {
    if (raw === undefined) continue;
    const value = (raw ?? '').trim();
    if (!value) {
      // "I do not know yet": a field that had a value goes back to its placeholder; one that was never there stays out.
      if (doc.hasIn(pathOf(key))) values.push([key, PLACEHOLDERS[key]]);
      continue;
    }
    if (/[\r\n]/.test(value) || isPlaceholder(value)) return fail(s.badText);
    if (looksLikeCredential(value)) return fail(getStrings(pkg.config.locale).ui.plan.secret);
    if (key.startsWith('dates.') && !isDate(value)) return fail(s.badDate(value));
    if (key === 'codePrefix' && !/^[A-Z0-9]{2,6}$/.test(value)) return fail(s.badPrefix);
    values.push([key, value]);
  }

  let trimmed = content;
  for (const key of parsed.data.notApplicable ?? []) {
    if (!OPTIONAL.has(key)) return fail(s.required(key));
    // Without a name there is no representative or approver: the whole entry goes.
    const path = pathOf(key);
    trimmed = removeKey(trimmed, key.endsWith('.name') ? path.slice(0, -1) : path);
  }
  const before = declaredAbsent(doc);
  const written = new Set(values.filter(([key, v]) => v !== PLACEHOLDERS[key]).map(([key]) => key as string));
  const declared = [...new Set([...before, ...(parsed.data.notApplicable ?? [])])].filter((k) => !written.has(k));
  let next = writeValues(trimmed, values);
  if (declared.join() !== before.join()) next = setYaml(next, ['delivery', 'notApplicable'], declared.length ? declared : undefined);
  if (next === content) return { status: 200, etag, body: responseOf(content, etag) };
  const valid = createManifestSchema(pkg.config.locale).safeParse(YAML.parse(next));
  if (!valid.success) return fail(valid.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));

  const tmp = `${pkg.configPath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, next, 'utf8');
  fs.renameSync(tmp, pkg.configPath);
  const saved = read(pkg.configPath).etag;
  return { status: 200, etag: saved, body: responseOf(next, saved) };
}
