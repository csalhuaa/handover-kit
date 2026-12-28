/**
 * The YAML records an agent leaves in a document folder (5-second reading test, completeness audit) and the content
 * hashes (`huella`) that tell whether the sources changed since. File dates mean nothing after a clone or checkout.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import YAML, { isMap } from 'yaml';

export const READING_RECORDS = ['prueba-lectura.yaml', 'reading-test.yaml'];
export const COMPLETENESS_RECORDS = ['completitud.yaml', 'completeness.yaml'];

export interface ReviewRecord {
  name: string;
  path: string;
  /** The YAML as a map, or why it cannot be used. */
  data?: Record<string, unknown>;
  problem?: 'yaml' | 'shape';
  detail?: string;
}

const isPlainMap = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The first non-empty record of `names` in the document folder. */
export function readRecord(docDir: string, names: string[]): ReviewRecord | undefined {
  for (const name of names) {
    const file = path.join(docDir, name);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (text.trim().length === 0) continue;
    const doc = YAML.parseDocument(text);
    if (doc.errors.length > 0) return { name, path: file, problem: 'yaml', detail: doc.errors[0].message.split('\n')[0] };
    let data: unknown;
    try {
      data = doc.toJS();
    } catch (err) {
      return { name, path: file, problem: 'yaml', detail: err instanceof Error ? err.message : String(err) };
    }
    if (!isPlainMap(data) || (data.huella !== undefined && !isPlainMap(data.huella))) return { name, path: file, problem: 'shape' };
    return { name, path: file, data };
  }
  return undefined;
}

/** sha256 of a text source, the same on Windows and Linux checkouts. */
export function contentHash(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

/** The existing tracked files, keyed by their posix path from the document folder. */
export function fingerprint(docDir: string, files: string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const file of files) {
    const absolute = path.resolve(docDir, file);
    if (fs.existsSync(absolute)) out.set(path.relative(docDir, absolute).replace(/\\/g, '/'), contentHash(absolute));
  }
  return out;
}

/** The first tracked file that changed since the record was written; undefined when it is up to date. */
export function staleSource(record: ReviewRecord, docDir: string, files: string[]): string | undefined {
  const stamped = record.data?.huella as Record<string, unknown> | undefined;
  if (stamped) {
    const current = fingerprint(docDir, files);
    for (const [key, hash] of current) if (stamped[key] !== hash) return path.posix.basename(key);
    const removed = Object.keys(stamped).find((key) => !current.has(key));
    return removed === undefined ? undefined : path.posix.basename(removed);
  }
  // Records written before `handover stamp`: only the file dates are left to compare.
  const recordTime = fs.statSync(record.path).mtimeMs;
  const newer = files
    .map((file) => path.resolve(docDir, file))
    .find((file) => fs.existsSync(file) && fs.statSync(file).mtimeMs > recordTime + 1000);
  return newer === undefined ? undefined : path.basename(newer);
}

/** Text of the record with its `huella` map written or replaced; the rest of the YAML and its comments stay. */
export function stampedRecord(text: string, hashes: Map<string, string>): string {
  const doc = YAML.parseDocument(text);
  if (doc.errors.length > 0 || !isMap(doc.contents)) throw new Error('invalid record');
  doc.set('huella', doc.createNode(Object.fromEntries(hashes)));
  const out = doc.toString({ lineWidth: 0 });
  return text.includes('\r\n') ? out.replace(/\r?\n/g, '\r\n') : out;
}

export interface CompletenessFindings {
  /** `cubierto` (or `covered`) is a non-empty list: the audit says what it looked at. */
  hasCoverage: boolean;
  gaps: string[];
}

/** What a completeness record says; anything written under `faltantes`/`missing` is a gap, whatever its shape. */
export function completenessFindings(data: Record<string, unknown>): CompletenessFindings {
  const gaps: string[] = [];
  for (const value of [data.faltantes, data.missing]) {
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry === null || entry === undefined) continue;
      const text = typeof entry === 'string' ? entry.trim() : JSON.stringify(entry);
      if (text) gaps.push(text);
    }
  }
  const hasCoverage = [data.cubierto, data.covered].some((v) => Array.isArray(v) && v.length > 0);
  return { hasCoverage, gaps };
}
