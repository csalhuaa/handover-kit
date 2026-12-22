/** Whatever documents a new package has, it builds: no template cites a document that may not be there. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkPackage } from '../src/check.js';
import { runCli } from '../src/commands.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { DOCUMENT_TYPES, loadPackage, type DocumentType } from '../src/manifest.js';
import { postSetupResponse } from '../src/ui/api/setup.js';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const DEFAULT: DocumentType[] = ['manual-usuario', 'manual-tecnico', 'manual-despliegue', 'notas-version', 'pruebas-aceptacion', 'acta-entrega'];
const CATALOG = [...DOCUMENT_TYPES];

function create(documents: DocumentType[], mobile = false): string {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-tpl-'));
  dirs.push(repo);
  execFileSync('git', ['init', '-q'], { cwd: repo });
  if (mobile) {
    fs.mkdirSync(path.join(repo, 'app', 'src', 'main'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'app', 'src', 'main', 'AndroidManifest.xml'), '<manifest/>\n');
    fs.writeFileSync(path.join(repo, 'app', 'build.gradle.kts'), 'plugins { id("com.android.application") }\n');
  }
  const pkg = path.join(repo, 'docs', 'handover');
  const res = postSetupResponse({ packageDir: pkg, repoDir: repo, locale: 'es', payload: { name: 'Demo', version: '1.0', client: null, prefix: 'DEM', documents }, kit: { version: 'x', command: 'handover', onPath: true, skillsDir: null } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return pkg;
}

/** Errors of a package nobody has worked on yet, apart from the delivered commit, which is fixed at the end. */
async function errors(pkg: string): Promise<string[]> {
  const result = await checkPackage({ pkg: loadPackage(pkg), repoDir: path.resolve(pkg, '..', '..') });
  return result.issues.filter((i) => i.level === 'error' && !/^source-commit/.test(i.code)).map((i) => `${i.code}: ${i.message}`);
}

const sets: Array<[string, DocumentType[]]> = [
  ...CATALOG.map((t): [string, DocumentType[]] => [`solo ${t}`, [t]]),
  ['la selección inicial', DEFAULT],
  ['todos', CATALOG],
  ...DEFAULT.map((t): [string, DocumentType[]] => [`la selección inicial sin ${t}`, DEFAULT.filter((x) => x !== t)]),
];

describe('un paquete nuevo siempre compila', () => {
  it.each(sets)('%s', async (_name, documents) => {
    expect(await errors(create(documents))).toEqual([]);
  });

  it.each([['solo', ['manual-despliegue']], ['con todos', CATALOG]] as Array<[string, DocumentType[]]>)('variante móvil del manual de despliegue, %s', async (_n, documents) => {
    const pkg = create(documents, true);
    expect(fs.readdirSync(path.join(pkg, 'documents', 'manual-despliegue')).join()).toContain('firma');
    expect(await errors(pkg)).toEqual([]);
  });

  it('genera el Word de todos, y sin informe de verificación el acta lo dice', async () => {
    const pkg = create(DEFAULT);
    const manifest = path.join(pkg, 'handover.yaml');
    fs.appendFileSync(manifest, '\npdf: { engine: none }\n');
    const out: string[] = [];
    const log = (m: string): void => void out.push(m);
    execFileSync('git', ['add', '-A'], { cwd: path.resolve(pkg, '..', '..') });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', 'commit', '-qm', 't'], { cwd: path.resolve(pkg, '..', '..') });
    expect(await runCli(['set-commit', '--dir', pkg], { io: { log, warn: log, error: log } }), out.join('\n')).toBe(0);
    expect(await runCli(['build', '--all', '--dir', pkg], { io: { log, warn: log, error: log } }), out.join('\n')).toBe(0);
    const loaded = loadPackage(pkg);
    const acta = loaded.documents.find((d) => d.type === 'acta-entrega')!;
    const text = JSON.stringify(prepareDocument(loaded, acta, loadDocumentSource(acta.dir, acta.relDir)!, { findings: [], results: [] }).parsed.blocks);
    expect(text).toContain('no incluye un informe de verificación');
    expect(text).not.toContain('si-existe');
  }, 120_000);
});
