import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import {
  applyGeneratedCover,
  buildVariableContext,
  loadDocumentSource,
  prepareDocument,
  resolveDataBlocks,
  resolveVariables,
  type VariableIssue,
} from '../src/document.js';
import { FindingsError, loadFindings, summarizeFindings } from '../src/findings.js';
import {
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  getDocumentOutputFilename,
  loadPackage,
  sanitizeFilename,
} from '../src/manifest.js';
import { parseManual } from '../src/manual/parse.js';
import {
  formatResultDate,
  importTestResults,
  isValidResultName,
  loadAllResults,
  parseTestResults,
  ResultsError,
} from '../src/results.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-p2-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createCaptureIo(): { io: CliIo; logs: string[]; warns: string[]; errors: string[] } {
  const logs: string[] = [];
  const warns: string[] = [];
  const errors: string[] = [];
  return {
    io: {
      log: (m) => logs.push(m),
      warn: (m) => warns.push(m),
      error: (m) => errors.push(m),
    },
    logs,
    warns,
    errors,
  };
}

function initTempGitRepo(): { repoDir: string; commit: string } {
  const repoDir = makeTempDir('handover-git-');
  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: repoDir, stdio: 'ignore' });
  fs.writeFileSync(path.join(repoDir, 'README.md'), '# Temp repo\n', 'utf8');
  execFileSync('git', ['add', 'README.md'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'Initial commit'], { cwd: repoDir, stdio: 'ignore' });
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: repoDir,
    encoding: 'utf8',
  }).trim();
  return { repoDir, commit };
}

async function readDocxXml(docxPath: string): Promise<string> {
  const buffer = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buffer);
  return zip.file('word/document.xml')!.async('string');
}

function xmlTextContent(xml: string): string {
  return xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

function buildManifest(locale: 'es' | 'en', repoRel: string, commit: string): string {
  return `locale: ${locale}
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: GRUTA
  product:
    name: "GRUTA Campo"
    version: "1.0"
  source:
    repo: "${repoRel.replace(/\\/g, '/')}"
    commit: "${commit}"
    branch: main
  client:
    organization: "GRUTA S.A.C."
    representative:
      name: "Carlos Ruiz"
      role: "Gerente General"
  approver:
    name: "Ana Pérez"
    role: "Gerente de Operaciones"
  provider:
    name: "Equipo Handover"
    members:
      - "Dev Uno"
      - "Dev Dos"
  contacts:
    - role: "Soporte técnico"
      name: "Luis Torres"
      phone: "+51 999 111 222"
      email: "soporte@example.com"
  dates:
    delivery: 2026-12-18
  technicalDeliverables:
    - name: "Código fuente"
      detail: "Repositorio Git, rama main"
documents:
  - { type: manual-usuario, version: "1.2", status: final }
  - { type: acta-entrega, version: "1.0", status: draft }
`;
}

const SAMPLE_FINDINGS_YAML = `- id: H-001
  title: "Botón Guardar no responde"
  severity: blocker
  where: "Web · Pedidos"
  found: { date: 2026-12-16, by: manual-usuario }
  status: fixed
  fix: { ref: "PR #107", commit: "c31710a" }
  note: "Corregido en v1.1"
- id: H-002
  title: "Filtro de fecha muestra formato inválido"
  severity: high
  where: "Web · Reportes"
  found: { date: 2026-12-17, by: manual-usuario }
  status: open
- id: H-003
  title: "Etiqueta menor duplicada"
  severity: low
  where: "Móvil · Perfil"
  found: { date: 2026-12-17 }
  status: accepted
`;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('findings.yaml validation', () => {
  it('returns [] when findings.yaml is absent', () => {
    const dir = makeTempDir();
    expect(loadFindings(path.join(dir, 'findings.yaml'))).toEqual([]);
  });

  it('loads valid findings and summarizes counts and open by severity', () => {
    const dir = makeTempDir();
    const fp = path.join(dir, 'findings.yaml');
    fs.writeFileSync(fp, SAMPLE_FINDINGS_YAML, 'utf8');

    const findings = loadFindings(fp, 'es');
    expect(findings).toHaveLength(3);
    expect(findings[0].found.date).toBe('2026-12-16');

    const summary = summarizeFindings(findings);
    expect(summary).toEqual({
      total: 3,
      open: 1,
      fixed: 1,
      accepted: 1,
      rejected: 0,
      openBySeverity: {
        blocker: 0,
        high: 1,
        medium: 0,
        low: 0,
      },
    });
  });

  it('rejects duplicate ids with line numbers', () => {
    const dir = makeTempDir();
    const fp = path.join(dir, 'findings.yaml');
    fs.writeFileSync(
      fp,
      SAMPLE_FINDINGS_YAML +
        `- id: H-001
  title: "Duplicado"
  severity: medium
  where: "Web"
  found: { date: 2026-12-18 }
  status: open
`,
      'utf8',
    );

    let err: unknown;
    try {
      loadFindings(fp, 'es');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(FindingsError);
    expect((err as Error).message).toMatch(/L21 .*duplicado.*línea 1/i);
  });

  it('rejects fixed status without fix or fix.commit and unquoted numeric commit', () => {
    const dir = makeTempDir();
    const fp = path.join(dir, 'findings.yaml');

    fs.writeFileSync(
      fp,
      `- id: H-010
  title: "Sin fix"
  severity: high
  where: "API"
  found: { date: 2026-12-18 }
  status: fixed
`,
      'utf8',
    );
    expect(() => loadFindings(fp, 'es')).toThrowError(/status "fixed" requieren el campo fix/i);

    fs.writeFileSync(
      fp,
      `- id: H-010
  title: "Fix sin commit"
  severity: high
  where: "API"
  found: { date: 2026-12-18 }
  status: fixed
  fix: { ref: "PR #12" }
`,
      'utf8',
    );
    expect(() => loadFindings(fp, 'en')).toThrowError(/require fix\.commit/i);

    fs.writeFileSync(
      fp,
      `- id: H-010
  title: "Commit numérico"
  severity: high
  where: "API"
  found: { date: 2026-12-18 }
  status: fixed
  fix: { ref: "PR #12", commit: 1234567 }
`,
      'utf8',
    );
    expect(() => loadFindings(fp, 'es')).toThrowError(/cadena entre comillas/i);
    expect(() => loadFindings(fp, 'en')).toThrowError(/quoted string/i);
  });

  it('rejects invalid id format and YAML syntax errors with line number', () => {
    const dir = makeTempDir();
    const fp = path.join(dir, 'findings.yaml');

    fs.writeFileSync(
      fp,
      `- id: BUG-1
  title: "Bad id"
  severity: low
  where: "UI"
  found: { date: 2026-12-18 }
  status: open
`,
      'utf8',
    );
    expect(() => loadFindings(fp, 'es')).toThrowError(/H-001/);

    fs.writeFileSync(fp, '- id: H-001\n  title: [unclosed\n', 'utf8');
    expect(() => loadFindings(fp, 'es')).toThrowError(/línea [23]/i);
  });
});

describe('results parsing & import', () => {
  it('validates result slugs', () => {
    expect(isValidResultName('backend')).toBe(true);
    expect(isValidResultName('e2e-web-2')).toBe(true);
    expect(isValidResultName('Foo')).toBe(false);
    expect(isValidResultName('a.b')).toBe(false);
    expect(isValidResultName('../evil')).toBe(false);
    expect(isValidResultName('has space')).toBe(false);
    expect(isValidResultName('')).toBe(false);
  });

  it('parses JUnit XML, Vitest JSON, Jest JSON, and Playwright JSON fixtures', () => {
    const fixturesDir = path.resolve('tests/fixtures/results');

    const junit = parseTestResults(
      fs.readFileSync(path.join(fixturesDir, 'junit.xml'), 'utf8'),
      'junit.xml',
    );
    expect(junit).toEqual({
      format: 'junit',
      total: 12,
      passed: 8,
      failed: 2,
      skipped: 2,
      files: 2,
      durationMs: 4321,
      failures: [
        { suite: 'auth', name: 'rejects bad password', message: 'expected 401' },
        { suite: 'orders', name: 'handles timeout', message: 'ECONNRESET' },
      ],
    });

    const vitest = parseTestResults(
      fs.readFileSync(path.join(fixturesDir, 'vitest.json'), 'utf8'),
      'vitest.json',
    );
    expect(vitest).toEqual({
      format: 'vitest',
      total: 15,
      passed: 12,
      failed: 1,
      skipped: 2,
      files: 4,
      durationMs: 1500,
    });

    const jest = parseTestResults(
      fs.readFileSync(path.join(fixturesDir, 'jest.json'), 'utf8'),
      'jest.json',
    );
    expect(jest).toEqual({
      format: 'jest',
      total: 23,
      passed: 18,
      failed: 2,
      skipped: 3,
      files: 3,
      durationMs: 2450,
    });

    const playwright = parseTestResults(
      fs.readFileSync(path.join(fixturesDir, 'playwright.json'), 'utf8'),
      'playwright.json',
    );
    expect(playwright).toEqual({
      format: 'playwright',
      total: 30,
      passed: 26,
      failed: 1,
      skipped: 3,
      durationMs: 18424,
    });

    const pwWithSuites = parseTestResults(
      JSON.stringify({
        stats: { expected: 5, unexpected: 0, skipped: 0, flaky: 0, duration: 1000 },
        suites: [
          { title: 'a', file: 'tests/a.spec.ts', suites: [{ title: 'nested', file: 'tests/a.spec.ts' }] },
          { title: 'b', file: 'tests/b.spec.ts' },
        ],
      }),
      'pw-suites.json',
    );
    expect(pwWithSuites.files).toBe(2);
  });

  it('handles nested JUnit testsuites and rejects unsupported formats', () => {
    const nested = `<testsuites>
      <testsuite name="outer" tests="4" failures="1">
        <testsuite name="inner-a" tests="2" failures="0" skipped="1" time="0.5"/>
        <testsuite name="inner-b" tests="2" failures="1" errors="0" time="1.2"/>
      </testsuite>
    </testsuites>`;
    expect(parseTestResults(nested, 'nested.xml')).toEqual({
      format: 'junit',
      total: 4,
      passed: 2,
      failed: 1,
      skipped: 1,
      files: 2,
      durationMs: 1700,
    });

    expect(() => parseTestResults('not json or xml', 'bad.txt')).toThrowError(ResultsError);
  });

  it('F2: counts direct testcase children of a suite that also has nested testsuites without double counting', () => {
    const xml =
      '<testsuite name="root" tests="3" failures="1"><testcase name="direct"><failure message="boom"/></testcase><testsuite name="nested" tests="2" failures="0"><testcase name="n1"/><testcase name="n2"/></testsuite></testsuite>';
    expect(parseTestResults(xml, 'mixed.xml')).toEqual({
      format: 'junit',
      total: 3,
      passed: 2,
      failed: 1,
      skipped: 0,
      files: 1,
      failures: [{ suite: 'root', name: 'direct', message: 'boom' }],
    });
  });

  it('F3: parses JUnit tags whose quoted attribute values contain ">"', () => {
    const xml = '<testsuite name="A -> B" tests="5" failures="1"><testcase name="t1"/></testsuite>';
    expect(parseTestResults(xml, 'arrow.xml')).toEqual({
      format: 'junit',
      total: 5,
      passed: 4,
      failed: 1,
      skipped: 0,
      files: 1,
    });
  });

  it('imports results with real git HEAD commit and dirty flag via CLI', async () => {
    const { repoDir, commit } = initTempGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    fs.mkdirSync(pkgDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), buildManifest('es', '../..', commit), 'utf8');
    fs.writeFileSync(path.join(repoDir, '.gitignore'), 'ignored.log\n', 'utf8');
    // Commit handover.yaml and .gitignore so repo is clean
    execFileSync('git', ['add', '.'], { cwd: repoDir, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'Add handover manifest'], { cwd: repoDir, stdio: 'ignore' });
    const headCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repoDir,
      encoding: 'utf8',
    }).trim();

    // Changes inside handover package dir and gitignored paths must NOT mark result dirty
    fs.writeFileSync(path.join(pkgDir, 'draft-note.md'), 'editing handover\n', 'utf8');
    fs.writeFileSync(path.join(repoDir, 'ignored.log'), 'temp log\n', 'utf8');

    const junitFile = path.resolve('tests/fixtures/results/junit.xml');
    const cleanIo = createCaptureIo();
    const code1 = await runCli(['results', 'import', 'backend', junitFile, '--dir', pkgDir], {
      io: cleanIo.io,
    });
    expect(code1).toBe(0);

    const storedClean = JSON.parse(
      fs.readFileSync(path.join(pkgDir, 'results', 'backend.json'), 'utf8'),
    );
    expect(storedClean).toMatchObject({
      name: 'backend',
      sourceFile: 'junit.xml',
      format: 'junit',
      total: 12,
      passed: 8,
      failed: 2,
      skipped: 2,
      files: 2,
      commit: headCommit,
      dirty: false,
    });
    expect(storedClean.dirtyFiles).toBeUndefined();
    expect(storedClean.importedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Now make the repo dirty outside handover dir (> 20 files to verify cap) and import Playwright results
    fs.writeFileSync(path.join(repoDir, 'dirty.txt'), 'uncommitted change\n', 'utf8');
    for (let i = 1; i <= 25; i++) {
      fs.writeFileSync(path.join(repoDir, `extra-${String(i).padStart(2, '0')}.txt`), 'x\n', 'utf8');
    }
    const pwFile = path.resolve('tests/fixtures/results/playwright.json');
    const dirtyIo = createCaptureIo();
    const code2 = await runCli(['results', 'import', 'e2e-web', pwFile, '--dir', pkgDir], {
      io: dirtyIo.io,
    });
    expect(code2).toBe(0);

    const loaded = loadAllResults(pkgDir);
    expect(loaded).toHaveLength(2);
    const e2e = loaded.find((r) => r.name === 'e2e-web')!;
    expect(e2e.dirty).toBe(true);
    expect(e2e.dirtyFiles).toHaveLength(20);
    expect(e2e.dirtyFiles).toContain('dirty.txt');
    expect(e2e.dirtyFiles?.some((f) => f.includes('draft-note.md'))).toBe(false);
    expect(e2e.commit).toBe(headCommit);
    expect(e2e.format).toBe('playwright');
  });
});

describe('variables, blocks, docx rendering, and status', () => {
  it('resolves {{results.*}} and {{findings.*}} with localized dates and reports unknown results with file:line', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abcdef1234567'), 'utf8');
    fs.writeFileSync(path.join(dir, 'findings.yaml'), SAMPLE_FINDINGS_YAML, 'utf8');
    fs.mkdirSync(path.join(dir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'results', 'backend.json'),
      JSON.stringify({
        name: 'backend',
        sourceFile: 'junit.xml',
        format: 'junit',
        total: 12,
        passed: 8,
        failed: 2,
        skipped: 2,
        commit: 'abcdef1234567890',
        dirty: false,
        importedAt: '2026-12-18T14:30:00.000Z',
      }),
      'utf8',
    );

    expect(formatResultDate('2026-12-18T14:30:00.000Z', 'es')).toBe('18/12/2026');
    expect(formatResultDate('2026-12-18T14:30:00.000Z', 'en')).toBe('2026-12-18');

    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    fs.mkdirSync(doc.dir, { recursive: true });
    fs.writeFileSync(
      path.join(doc.dir, '01-resumen.md'),
      [
        'Hallazgos: {{findings.total}} total, {{findings.open}} abierto, {{findings.fixed}} corregido.',
        'Backend: {{results.backend.total}}/{{results.backend.passed}}/{{results.backend.failed}}/{{results.backend.skipped}} {{results.backend.commit}} {{results.backend.date}}',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(doc.dir, '02-error.md'),
      'Línea 1\nFalta: {{results.desconocido.total}}\n',
      'utf8',
    );

    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const context = buildVariableContext(
      pkg,
      doc,
      loadFindings(path.join(dir, 'findings.yaml'), 'es'),
      loadAllResults(dir, 'es'),
    );
    const { markdown, errors } = resolveVariables(source, context, 'es');

    expect(markdown).toContain('Hallazgos: 3 total, 1 abierto, 1 corregido.');
    expect(markdown).toContain('Backend: 12/8/2/2 abcdef1 18/12/2026');
    expect(errors).toHaveLength(1);
    expect(errors[0].file).toBe('documents/acta-entrega/02-error.md');
    expect(errors[0].line).toBe(2);
    expect(errors[0].path).toBe('results.desconocido.total');
  });

  it('resolves variables only in code blocks marked vars (inline \\{{ is unescaped later by the parser)', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abcdef1234567'), 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    fs.mkdirSync(doc.dir, { recursive: true });
    fs.writeFileSync(
      path.join(doc.dir, '01-codigo.md'),
      [
        '```text vars',
        'git checkout {{source.commit}} `x` \\{{.Names}}',
        '```',
        '',
        '```text',
        'literal {{source.commit}}',
        '```',
        '',
        'Docker: `docker ps --format \\{{.Names}}` y `{{source.commit}}`.',
      ].join('\n'),
      'utf8',
    );
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const context = buildVariableContext(pkg, doc, [], []);
    const { markdown, errors } = resolveVariables(source, context, 'es');
    expect(errors).toEqual([]);
    expect(markdown).toContain('git checkout abcdef1234567 `x` {{.Names}}');
    expect(markdown).toContain('literal {{source.commit}}');
    expect(markdown).toContain('`docker ps --format \\{{.Names}}` y `{{source.commit}}`');
  });

  it('shows client and provider tax data under the party name in [[PARTES]]', () => {
    const dir = makeTempDir();
    const yaml = buildManifest('es', dir, 'abcdef1234567')
      .replace('organization: "GRUTA S.A.C."', 'organization: "GRUTA S.A.C."\n    taxId: "20123456789"\n    address: "Av. Lima 123"')
      .replace('name: "Equipo Handover"', 'name: "Equipo Handover"\n    taxId: "20999999999"');
    fs.writeFileSync(path.join(dir, 'handover.yaml'), yaml, 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    fs.mkdirSync(doc.dir, { recursive: true });
    fs.writeFileSync(path.join(doc.dir, '01-partes.md'), '# Acta\n\n## 1. Partes\n\n[[PARTES]]\n', 'utf8');
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    const t = prepared.parsed.blocks.find((b) => b.type === 'table');
    const first = t && t.type === 'table' ? t.rows.map((r) => r[0].raw) : [];
    expect(first[0]).toBe('GRUTA S.A.C.\nID fiscal: 20123456789\nAv. Lima 123');
    expect(first[1]).toBe('Equipo Handover\nID fiscal: 20999999999');
    expect(first[2]).toBe('Equipo Handover');
  });

  it('reports unknown block and invalid filter argument with file:line in multi-file documents', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abcdef1'), 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    fs.mkdirSync(doc.dir, { recursive: true });

    fs.writeFileSync(path.join(doc.dir, '01-ok.md'), '# Acta\n\n## 1. Inicio\n\n[[ENTREGABLES]]\n', 'utf8');
    fs.writeFileSync(
      path.join(doc.dir, '02-bad.md'),
      '## 2. Inválidos\n\n[[NOEXISTE]]\n[[HALLAZGOS estado=invalido]]\n[[PRUEBAS extra=1]]\n',
      'utf8',
    );

    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const context = buildVariableContext(pkg, doc);
    const ast = parseManual(source.markdown);
    const issues = resolveDataBlocks(ast, source, context);

    expect(issues).toHaveLength(3);
    expect(issues[0]).toMatchObject({ file: 'documents/acta-entrega/02-bad.md', line: 3 });
    expect(issues[1]).toMatchObject({ file: 'documents/acta-entrega/02-bad.md', line: 4 });
    expect(issues[2]).toMatchObject({ file: 'documents/acta-entrega/02-bad.md', line: 5 });
    expect(ast.counts.tables).toBe(1);
  });

  it('renders all blocks as captioned Word tables, counts them in [[TABLAS]], propagates manifest version changes, and prints status summary', async () => {
    const { repoDir, commit } = initTempGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    fs.mkdirSync(pkgDir, { recursive: true });
    const manifestPath = path.join(pkgDir, 'handover.yaml');
    fs.writeFileSync(manifestPath, buildManifest('es', '../..', commit), 'utf8');
    fs.writeFileSync(path.join(pkgDir, 'findings.yaml'), SAMPLE_FINDINGS_YAML, 'utf8');

    const muDir = path.join(pkgDir, 'documents', 'manual-usuario');
    const aeDir = path.join(pkgDir, 'documents', 'acta-entrega');
    fs.mkdirSync(muDir, { recursive: true });
    fs.mkdirSync(aeDir, { recursive: true });

    fs.writeFileSync(
      path.join(muDir, 'manual.md'),
      '# Manual de Usuario\n\n## 1. Introducción\n\nContenido.\n',
      'utf8',
    );

    fs.writeFileSync(
      path.join(aeDir, '01-cabecera.md'),
      [
        '# Acta de Entrega',
        '# GRUTA Campo',
        '',
        '[[TOC]]',
        '',
        '[[TABLAS]]',
        '',
        '## 1. Entregables',
        '',
        'Manual vigente: {{docs.manual-usuario.code}} versión {{docs.manual-usuario.version}}.',
        '',
        '[[ENTREGABLES]]',
        '',
      ].join('\n'),
      'utf8',
    );

    fs.writeFileSync(
      path.join(aeDir, '02-anexos.md'),
      [
        '## 2. Hallazgos',
        '',
        'Total: {{findings.total}} ({{findings.open}} abierto, {{findings.fixed}} corregido).',
        '',
        '[[HALLAZGOS estado=abierto]]',
        '',
        '[[HALLAZGOS estado=corregido]]',
        '',
        '[[HALLAZGOS estado=todos]]',
        '',
        '## 3. Pruebas',
        '',
        '[[PRUEBAS]]',
        '',
        '## 4. Contactos y firmas',
        '',
        '[[CONTACTOS]]',
        '',
        '[[PARTES]]',
        '',
      ].join('\n'),
      'utf8',
    );

    // Import one result using helper with deterministic timestamp
    importTestResults({
      packageDir: pkgDir,
      name: 'backend',
      filePath: path.resolve('tests/fixtures/results/junit.xml'),
      repoDir,
      locale: 'es',
      importedAt: '2026-12-18T12:00:00.000Z',
    });

    const build1Io = createCaptureIo();
    const code1 = await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', pkgDir], {
      io: build1Io.io,
    });
    expect(code1).toBe(0);
    expect(build1Io.logs.some((l) => l.includes('7 tablas'))).toBe(true);

    const aeDocx = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx');
    const xml1 = await readDocxXml(aeDocx);
    const text1 = xmlTextContent(xml1);

    // List of tables + SEQ Tabla field (all 7 generated block tables counted)
    expect(xml1).toMatch(/TOC \\c (&quot;|")Tabla(&quot;|") \\h \\z/);
    expect(xml1.match(/SEQ Tabla/g) ?? []).toHaveLength(7);

    // Captions & content from every block
    expect(text1).toContain('Entregables');
    expect(text1).toContain('Código fuente');
    expect(text1).toContain('GRUTA-MU-001');
    expect(text1).toContain('versión 1.2');
    expect(text1).toContain('v1.2');

    expect(text1).toContain('Hallazgos abiertos');
    expect(text1).toContain('Hallazgos corregidos');
    expect(text1).toContain('H-001');
    expect(text1).toContain('H-002');
    expect(text1).toContain('H-003');
    expect(text1).toContain('Bloqueante');
    expect(text1).toContain('Corregido');
    expect(text1).toContain('PR #107 (c31710a)');

    expect(text1).toContain('Resultados de pruebas');
    expect(text1).toContain('backend');
    expect(text1).toContain('18/12/2026');
    expect(text1).toContain(commit.slice(0, 7));

    expect(text1).toContain('Contactos');
    expect(text1).toContain('Luis Torres');
    expect(text1).toContain('soporte@example.com');

    expect(text1).toContain('Partes y firmas');
    expect(text1).toContain('Carlos Ruiz');
    expect(text1).toContain('Dev Uno');
    expect(text1).toContain('Dev Dos');
    // Signature row height ~1.5 cm (~850 twips) with atLeast
    expect(xml1).toMatch(/w:trHeight[^>]*w:val="85[01]"[^>]*w:hRule="atLeast"/);

    // Change manual-usuario version in handover.yaml -> acta output updates automatically
    fs.writeFileSync(
      manifestPath,
      fs.readFileSync(manifestPath, 'utf8').replace('version: "1.2"', 'version: "2.0"'),
      'utf8',
    );
    const build2Io = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', pkgDir], { io: build2Io.io })).toBe(0);
    const text2 = xmlTextContent(await readDocxXml(aeDocx));
    expect(text2).toContain('versión 2.0');
    expect(text2).toContain('v2.0');
    expect(text2).not.toContain('versión 1.2');

    // status displays findings and results summaries
    const statusIo = createCaptureIo();
    expect(await runCli(['status', '--dir', pkgDir], { io: statusIo.io })).toBe(0);
    const statusOut = statusIo.logs.join('\n');
    expect(statusOut).toContain('Hallazgos: 3 total, 1 abierto(s) (bloqueante: 0, alta: 1, media: 0, baja: 0)');
    expect(statusOut).toContain('backend (junit): 12 total (8 aprobadas, 2 fallidas, 2 omitidas)');
    expect(statusOut).toContain(commit.slice(0, 7));
    expect(statusOut).toContain('18/12/2026');
  });

  it('supports English block aliases and English captions/headers/dates', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('en', dir, '1234567abcdef'), 'utf8');
    fs.writeFileSync(path.join(dir, 'findings.yaml'), SAMPLE_FINDINGS_YAML, 'utf8');
    fs.mkdirSync(path.join(dir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'results', 'unit.json'),
      JSON.stringify({
        name: 'unit',
        sourceFile: 'vitest.json',
        format: 'vitest',
        total: 10,
        passed: 9,
        failed: 1,
        skipped: 0,
        commit: '1234567abcdef',
        dirty: false,
        importedAt: '2026-12-18T10:00:00.000Z',
      }),
      'utf8',
    );

    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(
      path.join(aeDir, 'manual.md'),
      [
        '# Delivery Certificate',
        '',
        '[[TABLES]]',
        '',
        '## 1. Summary',
        '',
        '[[DELIVERABLES]]',
        '[[FINDINGS status=open]]',
        '[[FINDINGS status=fixed]]',
        '[[FINDINGS status=all]]',
        '[[TESTS]]',
        '[[CONTACTS]]',
        '[[PARTIES]]',
      ].join('\n'),
      'utf8',
    );

    const buildIo = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', dir], { io: buildIo.io })).toBe(0);
    expect(buildIo.logs.some((l) => l.includes('7 tables'))).toBe(true);

    const xml = await readDocxXml(
      path.join(aeDir, 'dist', 'GRUTA-AE-001 Delivery and acceptance certificate v1.0.docx'),
    );
    const text = xmlTextContent(xml);
    expect(xml).toMatch(/TOC \\c (&quot;|")Table(&quot;|") \\h \\z/);
    expect(xml.match(/SEQ Table/g) ?? []).toHaveLength(7);
    expect(text).toContain('Deliverables');
    expect(text).toContain('Open findings');
    expect(text).toContain('Fixed findings');
    expect(text).toContain('Test results');
    expect(text).toContain('2026-12-18');
    expect(text).toContain('Blocker');
    expect(text).toContain('Parties and signatures');
  });
});

describe('turn 2 refinements: manifest vars, catalog titles, chapterPageBreak, output filenames', () => {
  it('resolves {{...}} inside manifest and findings strings rendered by blocks and generated cover, and reports field paths on error', async () => {
    const dir = makeTempDir();
    const manifest = buildManifest('es', dir, '3117940abcdef')
      .replace(
        'detail: "Repositorio Git, rama main"',
        'detail: "Repositorio GitHub, rama {{source.branch}}, commit {{source.commit}}"',
      )
      .replace(
        'email: "soporte@example.com"',
        'email: "soporte@{{product.name}}.example"',
      )
      .replace(
        'role: "Gerente General"',
        'role: "Rep. de {{client.organization}}"',
      )
      .replace(
        'role: "Gerente de Operaciones"',
        'role: "Aprobador de {{product.name}}"',
      );
    fs.writeFileSync(path.join(dir, 'handover.yaml'), manifest, 'utf8');
    fs.writeFileSync(
      path.join(dir, 'findings.yaml'),
      `- id: H-001
  title: "Falla en {{product.name}} v{{product.version}}"
  severity: high
  where: "Web"
  found: { date: 2026-12-17 }
  status: fixed
  fix: { ref: "PR de {{product.name}}", commit: "c31710a" }
`,
      'utf8',
    );

    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(
      path.join(aeDir, 'manual.md'),
      '# Acta\n\n[[ENTREGABLES]]\n[[HALLAZGOS]]\n[[CONTACTOS]]\n[[PARTES]]\n',
      'utf8',
    );

    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const context = buildVariableContext(
      pkg,
      doc,
      loadFindings(path.join(dir, 'findings.yaml'), 'es'),
      [],
    );
    const ast = parseManual(source.markdown);
    const varErrors: VariableIssue[] = [];
    resolveDataBlocks(ast, source, context, varErrors);
    applyGeneratedCover(ast, pkg, doc, context, varErrors);
    expect(varErrors).toEqual([]);

    const tableText = (idx: number) =>
      ast.blocks
        .filter((b) => b.type === 'table')
        [idx].rows.map((r) => r.map((c) => c.raw).join(' | '))
        .join('\n');

    expect(tableText(0)).toContain('Repositorio GitHub, rama main, commit 3117940abcdef');
    expect(tableText(1)).toContain('Falla en GRUTA Campo v1.0');
    expect(tableText(1)).toContain('PR de GRUTA Campo (c31710a)');
    expect(tableText(2)).toContain('soporte@GRUTA Campo.example');
    expect(tableText(3)).toContain('Rep. de GRUTA S.A.C.');
    expect(
      ast.cover.metadata.find((m) => m.key === 'Revisado y aprobado por')?.value,
    ).toBe('Ana Pérez (Aprobador de GRUTA Campo)');

    // Unknown variable inside manifest/findings reports exact field path
    const badManifest = manifest.replace(
      'commit {{source.commit}}',
      'commit {{no.existe}}',
    );
    fs.writeFileSync(path.join(dir, 'handover.yaml'), badManifest, 'utf8');
    fs.writeFileSync(
      path.join(dir, 'findings.yaml'),
      `- id: H-001
  title: "Falla en {{hallazgo.malo}}"
  severity: high
  where: "Web"
  found: { date: 2026-12-17 }
  status: open
`,
      'utf8',
    );

    const buildIo = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', dir], { io: buildIo.io })).toBe(1);
    expect(buildIo.errors.some((e) => e.includes('delivery.technicalDeliverables[0].detail'))).toBe(true);
    expect(buildIo.errors.some((e) => e.includes('findings[0].title'))).toBe(true);
  });

  it('uses sentence-case real-delivery catalog titles and allows per-document title override', () => {
    expect(DOCUMENT_CATALOG['manual-usuario'].titles).toEqual({
      es: 'Manual de usuario',
      en: 'User manual',
    });
    expect(DOCUMENT_CATALOG['manual-despliegue'].titles).toEqual({
      es: 'Manual de despliegue y operación',
      en: 'Deployment and operations manual',
    });
    expect(DOCUMENT_CATALOG['informe-verificacion'].titles).toEqual({
      es: 'Informe de verificación funcional',
      en: 'Functional verification report',
    });
    expect(DOCUMENT_CATALOG['acta-entrega'].titles).toEqual({
      es: 'Acta de entrega y conformidad',
      en: 'Delivery and acceptance certificate',
    });
    expect(DOCUMENT_CATALOG['pruebas-aceptacion'].titles).toEqual({
      es: 'Plan y casos de pruebas de aceptación',
      en: 'Acceptance test plan and cases',
    });
    expect(DOCUMENT_CATALOG['notas-version'].titles).toEqual({
      es: 'Notas de versión',
      en: 'Release notes',
    });
    expect(DOCUMENT_CATALOG['manual-tecnico'].titles).toEqual({
      es: 'Manual técnico',
      en: 'Technical manual',
    });
    expect(DOCUMENT_CATALOG['diccionario-datos'].titles).toEqual({
      es: 'Diccionario de datos',
      en: 'Data dictionary',
    });
    expect(DOCUMENT_CATALOG['dependencias-licencias'].titles).toEqual({
      es: 'Inventario de dependencias y licencias',
      en: 'Dependencies and licenses inventory',
    });
    expect(DOCUMENT_CATALOG['guias-rapidas'].titles).toEqual({
      es: 'Guías rápidas',
      en: 'Quick guides',
    });

    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      buildManifest('es', dir, 'abc1234').replace(
        '{ type: acta-entrega, version: "1.0", status: draft }',
        '{ type: acta-entrega, version: "1.0", status: draft, title: "Acta personalizada" }',
      ),
      'utf8',
    );
    const pkg = loadPackage(dir);
    expect(pkg.documents[1].title).toBe('Acta personalizada');
  });

  it('applies chapterPageBreak catalog defaults, supports override, keeps true on legacy, and controls w:pageBreakBefore', async () => {
    const expectedTrue = [
      'manual-usuario',
      'manual-despliegue',
      'manual-tecnico',
      'diccionario-datos',
      'pruebas-aceptacion',
      'guias-rapidas',
    ];
    for (const type of DOCUMENT_TYPES) {
      expect(DOCUMENT_CATALOG[type].chapterPageBreak).toBe(expectedTrue.includes(type));
    }

    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abc1234'), 'utf8');
    const muDir = path.join(dir, 'documents', 'manual-usuario');
    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(muDir, { recursive: true });
    fs.mkdirSync(aeDir, { recursive: true });
    const twoChapters = '# Doc\n\n## 1. Uno\n\nTexto uno.\n\n## 2. Dos\n\nTexto dos.\n';
    fs.writeFileSync(path.join(muDir, 'manual.md'), twoChapters, 'utf8');
    fs.writeFileSync(path.join(aeDir, 'manual.md'), twoChapters, 'utf8');

    expect(await runCli(['build', '--all', '--no-pdf', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    const muXml = await readDocxXml(path.join(muDir, 'dist', 'GRUTA-MU-001 Manual de usuario v1.2.docx'));
    const aeXml = await readDocxXml(
      path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx'),
    );
    expect(muXml).toContain('<w:pageBreakBefore/>');
    expect(aeXml).not.toContain('<w:pageBreakBefore/>');

    // Override chapterPageBreak: true on acta-entrega
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      buildManifest('es', dir, 'abc1234').replace(
        '{ type: acta-entrega, version: "1.0", status: draft }',
        '{ type: acta-entrega, version: "1.0", status: draft, chapterPageBreak: true }',
      ),
      'utf8',
    );
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    const aeOverrideXml = await readDocxXml(
      path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx'),
    );
    expect(aeOverrideXml).toContain('<w:pageBreakBefore/>');

    // Legacy layout keeps chapterPageBreak = true
    const legacyDir = path.resolve('tests/fixtures/basic');
    expect(loadPackage(legacyDir).documents[0].chapterPageBreak).toBe(true);
  });

  it('sanitizes output filenames, keeps previous versions on disk, and reports current version in status', async () => {
    expect(sanitizeFilename('GRUTA-AE-001 Acta: entrega / v1? "ok"*  .')).toBe(
      'GRUTA-AE-001 Acta entrega v1 ok',
    );
    expect(
      getDocumentOutputFilename(
        { code: 'GRUTA-AE-001', title: 'Acta de entrega y conformidad', version: '1.0' },
        'manifest',
      ),
    ).toBe('GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx');
    expect(
      getDocumentOutputFilename(
        { code: '', title: 'Manual de usuario', version: '1.0' },
        'legacy',
      ),
    ).toBe('manual.docx');

    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(manifestPath, buildManifest('es', dir, 'abc1234'), 'utf8');
    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(path.join(aeDir, 'manual.md'), '# Acta\n\n## 1. Uno\n\nTexto.\n', 'utf8');

    const convertPdf = async (_docx: string, pdfPath: string) => {
      fs.writeFileSync(pdfPath, '%PDF-1.4\n', 'utf8');
      return { method: 'word' as const, fieldsUpdated: true, message: 'ok' };
    };
    expect(await runCli(['build', 'acta-entrega', '--dir', dir], { io: createCaptureIo().io, convertPdf })).toBe(0);

    const v1Docx = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx');
    const v1Pdf = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.pdf');
    expect(fs.existsSync(v1Docx)).toBe(true);
    expect(fs.existsSync(v1Pdf)).toBe(true);

    // Bump acta-entrega version to 1.1: status must show current (1.1) as not built yet while v1.0 stays on disk
    fs.writeFileSync(
      manifestPath,
      buildManifest('es', dir, 'abc1234').replace(
        '{ type: acta-entrega, version: "1.0", status: draft }',
        '{ type: acta-entrega, version: "1.1", status: draft }',
      ),
      'utf8',
    );
    const statusBefore = createCaptureIo();
    expect(await runCli(['status', '--dir', dir], { io: statusBefore.io })).toBe(0);
    expect(
      statusBefore.logs.some(
        (l) =>
          l.includes('GRUTA-AE-001 Acta de entrega y conformidad v1.1.docx') &&
          l.includes('sin compilar'),
      ),
    ).toBe(true);

    expect(await runCli(['build', 'acta-entrega', '--dir', dir], { io: createCaptureIo().io, convertPdf })).toBe(0);
    const v2Docx = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.1.docx');
    const v2Pdf = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.1.pdf');
    expect(fs.existsSync(v1Docx)).toBe(true);
    expect(fs.existsSync(v1Pdf)).toBe(true);
    expect(fs.existsSync(v2Docx)).toBe(true);
    expect(fs.existsSync(v2Pdf)).toBe(true);

    const statusAfter = createCaptureIo();
    expect(await runCli(['status', '--dir', dir], { io: statusAfter.io })).toBe(0);
    expect(
      statusAfter.logs.some(
        (l) =>
          l.includes('GRUTA-AE-001 Acta de entrega y conformidad v1.1.docx') &&
          !l.includes('sin compilar'),
      ),
    ).toBe(true);
  });

  it('expands [[ENTORNOS]] and [[ENVIRONMENTS]] with optional note, resolves variables, and reports file:line on bad args', async () => {
    const esDir = makeTempDir();
    const esManifest = buildManifest('es', esDir, 'abc1234').replace(
      '  dates:',
      [
        '  environments:',
        '    - name: "Producción {{product.version}}"',
        '      url: "https://app.example.com"',
        '      note: "Activo para {{client.organization}}"',
        '    - name: "Pruebas"',
        '      url: "https://staging.example.com"',
        '  dates:',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(esDir, 'handover.yaml'), esManifest, 'utf8');
    const esAeDir = path.join(esDir, 'documents', 'acta-entrega');
    fs.mkdirSync(esAeDir, { recursive: true });
    fs.writeFileSync(path.join(esAeDir, 'manual.md'), '# Acta\n\n## 1. Entornos\n\n[[ENTORNOS]]\n', 'utf8');

    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', esDir], { io: createCaptureIo().io })).toBe(0);
    const esText = (await readDocxXml(
      path.join(esAeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx'),
    )).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(esText).toContain('Entornos');
    expect(esText).toContain('Entorno');
    expect(esText).toContain('Dirección');
    expect(esText).toContain('Observaciones');
    expect(esText).toContain('Producción 1.0');
    expect(esText).toContain('Activo para GRUTA S.A.C.');
    expect(esText).toContain('https://staging.example.com');

    // Bad args report file:line
    fs.writeFileSync(path.join(esAeDir, 'manual.md'), '# Acta\n\n## 1. Entornos\n\n[[ENTORNOS extra]]\n', 'utf8');
    const badArgsIo = createCaptureIo();
    expect(await runCli(['lint', 'acta-entrega', '--dir', esDir], { io: badArgsIo.io })).toBe(1);
    expect(
      badArgsIo.errors.some(
        (e) =>
          e.includes('documents/acta-entrega/manual.md:5') &&
          e.includes('invalid-block') &&
          e.includes('extra'),
      ),
    ).toBe(true);

    // Unresolved variable inside environments[0].note reports field path
    fs.writeFileSync(
      path.join(esDir, 'handover.yaml'),
      esManifest.replace('Activo para {{client.organization}}', 'Activo para {{no.existe}}'),
      'utf8',
    );
    fs.writeFileSync(path.join(esAeDir, 'manual.md'), '# Acta\n\n## 1. Entornos\n\n[[ENTORNOS]]\n', 'utf8');
    const badVarIo = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', esDir], { io: badVarIo.io })).toBe(1);
    expect(badVarIo.errors.some((e) => e.includes('delivery.environments[0].note'))).toBe(true);

    // English [[ENVIRONMENTS]]
    const enDir = makeTempDir();
    const enManifest = buildManifest('en', enDir, 'abc1234').replace(
      '  dates:',
      [
        '  environments:',
        '    - name: "Production"',
        '      url: "https://prod.example.com"',
        '      note: "Live instance"',
        '  dates:',
      ].join('\n'),
    );
    fs.writeFileSync(path.join(enDir, 'handover.yaml'), enManifest, 'utf8');
    const enAeDir = path.join(enDir, 'documents', 'acta-entrega');
    fs.mkdirSync(enAeDir, { recursive: true });
    fs.writeFileSync(path.join(enAeDir, 'manual.md'), '# Cert\n\n## 1. Environments\n\n[[ENVIRONMENTS]]\n', 'utf8');

    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', enDir], { io: createCaptureIo().io })).toBe(0);
    const enText = (await readDocxXml(
      path.join(enAeDir, 'dist', 'GRUTA-AE-001 Delivery and acceptance certificate v1.0.docx'),
    )).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(enText).toContain('Environments');
    expect(enText).toContain('Environment');
    expect(enText).toContain('URL');
    expect(enText).toContain('Notes');
    expect(enText).toContain('Live instance');
  });

  it('expands [[DOCUMENTOS]]/[[DOCUMENTS]], shows Archivos column in [[PRUEBAS]] when files is present, and renders finding legacyId under id', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abc1234'), 'utf8');
    const findingsWithLegacy = `- id: H-001
  legacyId: "Hallazgo 3"
  title: "Error con id legado"
  severity: high
  where: "Módulo A"
  found: { date: 2026-12-18 }
  status: open
`;
    fs.writeFileSync(path.join(dir, 'findings.yaml'), findingsWithLegacy, 'utf8');
    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(
      path.join(aeDir, 'manual.md'),
      '# Acta\n\n## 1. Docs\n\n[[DOCUMENTOS]]\n\n## 2. Pruebas\n\n[[PRUEBAS]]\n\n## 3. Hallazgos\n\n[[HALLAZGOS]]\n',
      'utf8',
    );

    const pkg = loadPackage(dir);
    const doc = pkg.documents.find((d) => d.type === 'acta-entrega')!;
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const findings = loadFindings(path.join(dir, 'findings.yaml'), 'es');

    // Without files in results -> no Archivos column
    const astNoFiles = parseManual(source.markdown);
    resolveDataBlocks(
      astNoFiles,
      source,
      buildVariableContext(pkg, doc, findings, [
        {
          name: 'smoke',
          sourceFile: 'smoke.json',
          format: 'playwright',
          total: 5,
          passed: 5,
          failed: 0,
          skipped: 0,
          commit: 'abc1234',
          dirty: false,
          importedAt: '2026-12-18T12:00:00.000Z',
        },
      ]),
    );
    const testsNoFiles = astNoFiles.blocks.find((b) => b.type === 'table' && b.caption === 'Resultados de pruebas');
    expect(testsNoFiles && testsNoFiles.type === 'table' && testsNoFiles.headers.map((h) => h.raw)).not.toContain('Archivos');

    // [[DOCUMENTOS]] excludes current document (acta-entrega) and includes manual-usuario with localized status
    const docsTable = astNoFiles.blocks.find((b) => b.type === 'table' && b.caption === 'Documentos relacionados');
    expect(docsTable && docsTable.type === 'table').toBe(true);
    if (docsTable && docsTable.type === 'table') {
      expect(docsTable.rows).toHaveLength(1);
      expect(docsTable.rows[0].map((c) => c.raw)).toEqual([
        'GRUTA-MU-001',
        'Manual de usuario',
        'v1.2',
        'Final',
      ]);
    }

    // With files in results -> Archivos column appears, legacyId renders under id in docx as 2 paragraphs
    fs.mkdirSync(path.join(dir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'results', 'unit.json'),
      JSON.stringify({
        name: 'unit',
        sourceFile: 'junit.xml',
        format: 'junit',
        total: 10,
        passed: 10,
        failed: 0,
        skipped: 0,
        files: 3,
        commit: 'abc1234',
        dirty: false,
        importedAt: '2026-12-18T12:00:00.000Z',
      }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(dir, 'results', 'e2e.json'),
      JSON.stringify({
        name: 'e2e',
        sourceFile: 'playwright.json',
        format: 'playwright',
        total: 4,
        passed: 4,
        failed: 0,
        skipped: 0,
        commit: 'abc1234',
        dirty: false,
        importedAt: '2026-12-18T12:00:00.000Z',
      }),
      'utf8',
    );

    const buildIo = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', dir], { io: buildIo.io })).toBe(0);
    const aeDocx = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx');
    const xml = await readDocxXml(aeDocx);
    const text = xmlTextContent(xml);
    expect(text).toContain('Archivos');
    expect(text).toContain('H-001');
    expect(text).toContain('Hallazgo 3');
    // H-001 and Hallazgo 3 are in separate <w:p> paragraphs inside the same <w:tc>
    expect(xml).toMatch(/<w:tc>[\s\S]*?<w:p>[\s\S]*?H-001[\s\S]*?<\/w:p>\s*<w:p>[\s\S]*?Hallazgo 3[\s\S]*?<\/w:p>[\s\S]*?<\/w:tc>/);
  });
});

describe('delivery fixes: cross-document refs, verified findings, lookup procedures, heading levels', () => {
  it('resolves {{ref:doc#anchor}} to "apartado n.n del <título>" and reports missing doc/anchor as errors', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abcdef1'), 'utf8');
    const pkg = loadPackage(dir);
    const manual = pkg.documents[0];
    const acta = pkg.documents[1];
    fs.mkdirSync(manual.dir, { recursive: true });
    fs.mkdirSync(acta.dir, { recursive: true });
    fs.writeFileSync(
      path.join(manual.dir, '01-m.md'),
      '# M\n\n## 1. Uno\n\n### 1.1 Sub {#sub-uno}\n\n### Sin numero {#sin-num}\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(acta.dir, '01-a.md'),
      [
        '## 1. Ref',
        '',
        'Ver {{ref:manual-usuario#sub-uno}}.',
        'Mal {{ref:manual-usuario#nope}} y {{ref:no-doc#x}} y {{ref:manual-usuario#sin-num}}.',
      ].join('\n'),
      'utf8',
    );
    const source = loadDocumentSource(acta.dir, acta.relDir)!;
    const { markdown, errors } = resolveVariables(source, buildVariableContext(pkg, acta), 'es');
    expect(markdown).toContain(`Ver apartado 1.1 del ${manual.title}.`);
    expect(errors).toHaveLength(3);
    expect(errors[0].message).toContain('#nope');
    expect(errors[1].message).toContain('no-doc');
    expect(errors[2].message).toContain('no tiene número');
  });

  it('accepts and renders verified in findings, rejects a malformed one', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abcdef1'), 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[1];
    fs.mkdirSync(doc.dir, { recursive: true });
    fs.writeFileSync(path.join(doc.dir, '01-a.md'), '## 1. H\n\n[[HALLAZGOS]]\n', 'utf8');
    const f = path.join(dir, 'findings.yaml');
    fs.writeFileSync(
      f,
      `- id: H-001\n  title: T\n  severity: low\n  where: x\n  found: { date: 2026-12-01 }\n  status: open\n  verified: { date: 2026-12-10, method: "ejecutado en entorno desechable" }\n`,
      'utf8',
    );
    const findings = loadFindings(f);
    expect(findings[0].verified).toEqual({ date: '2026-12-10', method: 'ejecutado en entorno desechable' });
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings, results: [] });
    const t = prepared.parsed.blocks.find((b) => b.type === 'table');
    expect(t && t.type === 'table' ? t.rows[0][3].raw : '').toContain('Verificado: 2026-12-10');

    fs.writeFileSync(f, `- id: H-001\n  title: T\n  severity: low\n  where: x\n  found: { date: 2026-12-01 }\n  status: open\n  verified: { date: 2026-12-10 }\n`, 'utf8');
    expect(() => loadFindings(f)).toThrow(FindingsError);
  });

  it('parse: lookup marker is hidden, level 5+ headings get a dedicated code, chapters count numbered ones only', () => {
    const parsed = parseManual(
      '# T\n\n## Índice\n\n## 1. A\n\n### 1.1 Consultar\n\nTipo: consulta\n\n**Pasos:**\n\n1. x\n\n##### Profundo\n\n## Anexo A\n',
    );
    const h = parsed.blocks.find((b) => b.type === 'heading' && b.text === '1.1 Consultar');
    expect(h && h.type === 'heading' && h.lookup).toBe(true);
    expect(JSON.stringify(parsed.blocks)).not.toContain('Tipo: consulta');
    expect(parsed.problems.some((p) => p.code === 'heading-level-unsupported')).toBe(true);
    expect(parsed.counts.chapters).toBe(1);
  });
});

describe('[[HALLAZGOS]] inline code', () => {
  it('renders `code` spans of findings fields as code runs, not literal backticks', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), buildManifest('es', dir, 'abc1234'), 'utf8');
    fs.writeFileSync(
      path.join(dir, 'findings.yaml'),
      `- id: H-001
  title: "Falla en \`POST /api/x\` con 2 * 3 y snake_case"
  severity: high
  where: "Módulo A"
  found: { date: 2026-12-18 }
  status: open
`,
      'utf8',
    );
    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(path.join(aeDir, 'manual.md'), '# Acta\n\n## 1. Hallazgos\n\n[[HALLAZGOS]]\n', 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents.find((d) => d.type === 'acta-entrega')!;
    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const ast = parseManual(source.markdown);
    resolveDataBlocks(ast, source, buildVariableContext(pkg, doc, loadFindings(path.join(dir, 'findings.yaml'), 'es'), []));
    const table = ast.blocks.find((b) => b.type === 'table');
    expect(table && table.type === 'table').toBe(true);
    if (table && table.type === 'table') {
      const title = table.rows[0][1];
      expect(title.inlines).toEqual([
        { type: 'text', text: 'Falla en ' },
        { type: 'code', text: 'POST /api/x' },
        { type: 'text', text: ' con 2 * 3 y snake_case' },
      ]);
      expect(table.rows[0][0].inlines).toEqual([{ type: 'text', text: 'H-001' }]);
    }
  });
});
