/** GET and PATCH /api/plan: the decisions of the delivery, written over the lines of handover.yaml they replace. */
import { documentKind } from '../../manifest.js';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import { valueLooksSecret } from '../../facts-util.js';
import { loadFactsData } from '../../facts.js';
import { getStrings, planWords } from '../../i18n.js';
import { createManifestSchema, loadPackage, type LoadedPackage } from '../../manifest.js';
import {
  DESTINATIONS,
  partStatus,
  PART_DOCUMENTS,
  PLAN_PARTS,
  REVISE_PREFIX,
  supportContact,
  temporaryEnvironment,
  type Plan,
  type PlanContact,
  type PlanEnvironment,
  type PlanPart,
  type PlanSource,
} from '../../plan.js';
import { addReviewItem, loadReviewFile, normalizeEtag, updateReviewItem } from '../../review.js';
import { looksLikeTemplate } from '../../scaffold.js';
import { setYaml } from '../../yaml-edit.js';
import type { ApiError, PlanResponse } from '../contract.js';

export interface PlanHttpResult {
  status: number;
  etag?: string;
  body: unknown;
}

/** A label followed by something that reads like its value: «clave: Abc123», "password=x9!". */
const CREDENTIAL = /\b(contrase(?:ñ|n)a|password|passwd|clave|token|secret|api[ _-]?key|pwd)\b\s*[:=]\s*(?=\S*[\d!@#$%^&*_])\S{4,}/i;
export const looksLikeCredential = (value: string): boolean => CREDENTIAL.test(value) || value.split(/\s+/).some(valueLooksSecret);

const SERVICE_HINTS: Array<[RegExp, string]> = [
  [/^(SMTP|MAIL|SENDGRID|RESEND|MAILGUN|POSTMARK)/i, 'Correo saliente'],
  [/(OPENAI|ANTHROPIC|GEMINI|GROQ|MISTRAL|OPENROUTER|ELEVENLABS|DEEPGRAM)/i, 'Proveedor de inteligencia artificial'],
  [/(MAPBOX|GOOGLE_MAPS|MAPS_API|MAPTILER)/i, 'Mapas'],
  [/(^S3_|^R2_|CLOUDINARY|AWS_BUCKET|_BUCKET$)/i, 'Almacenamiento de archivos'],
  [/(STRIPE|PAYPAL|MERCADOPAGO|CULQI|NIUBIZ)/i, 'Pasarela de pagos'],
  [/(TWILIO|WHATSAPP|SMS_)/i, 'Mensajería (SMS o WhatsApp)'],
  [/(FIREBASE|^FCM_)/i, 'Firebase (notificaciones o autenticación)'],
  [/SENTRY/i, 'Monitoreo de errores'],
];

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'docs', '.gradle', 'vendor', 'target']);

/** What the repository has, to offer first the destinations that fit it. */
function repoHints(repoDir: string): { docker: boolean; mobile: boolean } {
  const found = { docker: false, mobile: false };
  const walk = (dir: string, depth: number): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (depth < 3 && !SKIP.has(e.name)) walk(path.join(dir, e.name), depth + 1);
      } else if (/^(docker-)?compose[\w.-]*\.ya?ml$|^Dockerfile/i.test(e.name)) found.docker = true;
      else if (e.name === 'AndroidManifest.xml') found.mobile = true;
    }
  };
  walk(repoDir, 0);
  return found;
}

const sourceOf = (pkg: LoadedPackage): PlanSource => {
  const d = pkg.manifest?.delivery;
  return { internal: d?.internal, plan: d?.plan as Plan | undefined, contacts: d?.contacts, environments: d?.environments };
};

function read(configPath: string): { content: string; etag: string } {
  const buf = fs.readFileSync(configPath);
  return { content: buf.toString('utf8'), etag: createHash('sha256').update(buf).digest('hex') };
}

const writtenDocs = (pkg: LoadedPackage) => new Set(pkg.documents.filter((d) => !looksLikeTemplate(d.dir, documentKind(d))).map((d) => d.type));

function responseOf(pkg: LoadedPackage, etag: string): PlanResponse {
  const source = sourceOf(pkg);
  const written = writtenDocs(pkg);
  const repoDir = path.resolve(pkg.dir, pkg.manifest?.delivery.source?.repo ?? '../..');
  let env: string[] = [];
  try {
    env = loadFactsData(pkg.dir)?.env.map((e) => e.name) ?? [];
  } catch {
    // Unreadable facts are reported by check; there are just no suggestions.
  }
  const contact = supportContact(source.contacts);
  const temporary = temporaryEnvironment(source.environments);
  return {
    etag,
    plan: source.plan ?? {},
    parts: Object.fromEntries(
      PLAN_PARTS.map((part) => {
        const documents = pkg.documents.filter((d) => PART_DOCUMENTS[part].includes(documentKind(d))).map((d) => ({ type: d.type, title: d.title, written: written.has(d.type) }));
        // An internal delivery is asked where it runs, its accounts and support; acceptance only when its document is there.
        const skipped = source.internal && (part === 'temporary' || part === 'handover' || (part === 'acceptance' && !pkg.documents.some((d) => d.type === 'pruebas-aceptacion')));
        return [part, skipped ? { state: 'decided', missing: [], documents, skipped: true } : { ...partStatus(part, source), documents }];
      }),
    ) as PlanResponse['parts'],
    supportContact: contact ? { name: contact.name, phone: contact.phone ?? '', email: contact.email ?? '' } : null,
    temporaryUrl: temporary?.url ?? null,
    hints: repoHints(repoDir),
    suggestedAccounts: [...new Set(SERVICE_HINTS.filter(([re]) => env.some((name) => re.test(name))).map(([, label]) => label))],
    roles: (pkg.manifest?.app.roles ?? []).map((r) => r.name ?? r.id),
  };
}

export function getPlanResponse(pkg: LoadedPackage): PlanHttpResult {
  const { etag } = read(pkg.configPath);
  return { status: 200, etag, body: responseOf(pkg, etag) };
}

const short = z.string().max(200).optional();
const long = z.string().max(600).optional();
const answer = <T extends z.ZodTypeAny>(shape: T) => z.union([z.literal('unknown'), shape]);
const VALUES: Record<PlanPart, z.ZodTypeAny> = {
  destination: answer(z.object({ type: z.enum(DESTINATIONS), service: short, system: short, domain: short, https: short, operator: short, distribution: short }).strict()),
  temporary: answer(z.union([z.literal('none'), z.object({ platform: short, url: short, until: short, moveData: z.enum(['yes', 'no', '']).optional() }).strict()])),
  handover: answer(z.enum(['source', 'running', 'both'])),
  accounts: answer(z.union([z.literal('none'), z.array(z.object({ service: z.string().max(200), owner: short, payer: short }).strict()).max(40)])),
  support: answer(
    z
      .object({ duration: short, start: short, covered: long, excluded: long, hours: short, response: short, contact: z.object({ name: short, phone: short, email: short }).strict().optional() })
      .strict(),
  ),
  acceptance: answer(z.object({ testers: z.array(z.object({ name: z.string().max(200), role: short }).strict()).max(40).optional(), where: short, from: short, to: short }).strict()),
};

const updateSchema = z.object({ part: z.enum(PLAN_PARTS), value: z.unknown() }).strict();

/** Trims every text and drops the empty ones; rows of a list that have no main field go away. */
function clean(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value)) return value.map(clean).filter((v) => typeof v === 'object' && v !== null && ('service' in v || 'name' in v));
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

function textsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : [];
}

const isDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/** `delivery.contacts[i]` or `delivery.environments[i]`: an existing entry keeps its other fields. */
function putEntry<T extends object>(content: string, list: 'contacts' | 'environments', index: number, current: T | undefined, value: T | undefined): string {
  const doc = YAML.parseDocument(content);
  const length = ((doc.toJS() as { delivery?: Record<string, unknown[]> })?.delivery?.[list] ?? []).length;
  if (value === undefined) return index < 0 ? content : setYaml(content, ['delivery', list, index], undefined);
  const next = { ...current, ...value };
  for (const [k, v] of Object.entries(next)) if (v === undefined) delete (next as Record<string, unknown>)[k];
  return setYaml(content, ['delivery', list, index < 0 ? length : index], next);
}

export function patchPlanResponse(options: { pkg: LoadedPackage; repoDir: string; payload: unknown; ifMatchHeader: string | undefined }): PlanHttpResult {
  const { pkg, repoDir, payload, ifMatchHeader } = options;
  const s = getStrings(pkg.config.locale).ui.plan;
  const fail = (message: string): PlanHttpResult => ({ status: 400, body: { error: message } satisfies ApiError });
  const { content, etag } = read(pkg.configPath);
  if (normalizeEtag(ifMatchHeader) !== etag) {
    return { status: 409, etag, body: { error: s.conflict, current: responseOf(pkg, etag), etag } satisfies ApiError };
  }
  const request = updateSchema.safeParse(payload);
  if (!request.success) return fail(s.invalid('part, value'));
  const { part } = request.data;
  // null takes the answer back (undo): only delivery.plan.<part> goes; contacts and environments stay.
  if (request.data.value === null) return save(pkg, content, setYaml(content, ['delivery', 'plan', part], undefined), () => []);
  const parsed = VALUES[part].safeParse(request.data.value);
  if (!parsed.success) return fail(s.invalid(part));
  // A form saved with nothing filled in is still an answer.
  const value = clean(parsed.data) ?? {};
  if (textsOf(value).some((t) => looksLikeCredential(t))) return fail(s.secret);
  if (textsOf(value).some((t) => /[\r\n]|<[^<>]*>|\[(?:por |TBD|TODO)|\{\{/i.test(t))) return fail(s.badText);

  const source = sourceOf(pkg);
  const contacts = source.contacts ?? [];
  const environments = source.environments ?? [];
  let next = content;
  let planValue: unknown = value;

  if (part === 'temporary') {
    const current = temporaryEnvironment(environments);
    const index = current ? environments.indexOf(current) : -1;
    if (value === 'none') {
      next = putEntry(next, 'environments', index, current, undefined);
    } else if (value !== 'unknown') {
      const { url, ...rest } = (value ?? {}) as { url?: string; until?: string };
      if (rest.until && !isDate(rest.until)) return fail(s.badDate(rest.until));
      // Saving only what is known: the part is answered even with nothing filled in.
      planValue = rest;
      const same = url ? environments.find((e) => e.url === url) : undefined;
      const target = current ?? same;
      const at = target ? environments.indexOf(target) : -1;
      if (url) next = putEntry<PlanEnvironment>(next, 'environments', at, target, { name: target?.name ?? s.temporaryName, url, temporary: true });
      else next = putEntry(next, 'environments', index, current, undefined);
    }
  }
  if (part === 'support' && value !== 'unknown') {
    const { contact, ...rest } = (value ?? {}) as { contact?: { name?: string; phone?: string; email?: string } };
    planValue = rest;
    const current = supportContact(contacts);
    if (contact) {
      if (!contact.name) return fail(s.contactName);
      const entry = { role: current?.role ?? s.supportRole, name: contact.name, phone: contact.phone, email: contact.email, support: true } as PlanContact;
      next = putEntry<PlanContact>(next, 'contacts', current ? contacts.indexOf(current) : -1, current, entry);
    }
  }
  if (part === 'acceptance' && value && value !== 'unknown') {
    for (const date of [(value as { from?: string }).from, (value as { to?: string }).to]) if (date && !isDate(date)) return fail(s.badDate(date));
  }
  if (part === 'accounts' && Array.isArray(value) && value.length === 0) planValue = undefined;

  next = setYaml(next, ['delivery', 'plan', part], planValue);
  return save(pkg, content, next, (fresh) => (part === 'destination' ? askRevision(fresh, repoDir, source.plan?.destination, planValue as Plan['destination']) : []));
}

function save(pkg: LoadedPackage, content: string, next: string, revision: (fresh: LoadedPackage) => string[]): PlanHttpResult {
  const s = getStrings(pkg.config.locale).ui.plan;
  const fail = (message: string): PlanHttpResult => ({ status: 400, body: { error: message } satisfies ApiError });
  const valid = createManifestSchema(pkg.config.locale).safeParse(YAML.parse(next));
  if (!valid.success) return fail(s.invalid(valid.error.issues.map((i) => i.path.join('.')).join(', ')));

  if (next !== content) {
    const tmp = `${pkg.configPath}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, next, 'utf8');
    fs.renameSync(tmp, pkg.configPath);
  }
  const written = read(pkg.configPath).etag;
  const fresh = loadPackage(pkg.dir);
  const revise = revision(fresh);
  return { status: 200, etag: written, body: { ...responseOf(fresh, written), revise } satisfies PlanResponse };
}

/**
 * The destination changed and some documents already describe another one (or none): a review note per written
 * document, which reaches the agent through the brief like any other note. Returns their titles.
 */
function askRevision(pkg: LoadedPackage, repoDir: string, before: Plan['destination'], after: Plan['destination']): string[] {
  const typeOf = (d: Plan['destination']) => (d && d !== 'unknown' ? d.type : null);
  const to = typeOf(after);
  if (!to || typeOf(before) === to) return [];
  const locale = pkg.config.locale;
  const names = planWords(locale, pkg.manifest?.delivery.internal).destinations;
  const written = writtenDocs(pkg);
  const docs = pkg.documents.filter((d) => PART_DOCUMENTS.destination.includes(documentKind(d)) && written.has(d.type));
  const from = typeOf(before);
  const prompt = `${REVISE_PREFIX}: ${from ? names[from] : 'sin decidir'} → ${names[to]}. Revisa este documento.`;
  for (const doc of docs) {
    for (const item of loadReviewFile(pkg.dir, locale, repoDir).items) {
      if (item.status === 'open' && item.target.document === doc.type && item.prompt.startsWith(REVISE_PREFIX)) {
        updateReviewItem({ pkgDir: pkg.dir, id: item.id, status: 'dismissed', locale, repoDir });
      }
    }
    addReviewItem({ pkgDir: pkg.dir, locale, repoDir, request: { kind: 'edit-request', target: { document: doc.type, file: null, line: null, sha256: null }, prompt } });
  }
  return docs.map((d) => d.title);
}
