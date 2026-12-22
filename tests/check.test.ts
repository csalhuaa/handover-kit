import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CheckIssue } from '../src/check.js';
import { runCli, type CliIo } from '../src/commands.js';
import { getDocumentOutputFilename, loadPackage } from '../src/manifest.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-check-'): string {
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

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initGitRepo(): { repoDir: string; commitA: string } {
  const repoDir = makeTempDir('handover-check-git-');
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 'test@example.com');
  git(repoDir, 'config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(repoDir, 'app.txt'), 'v1\n', 'utf8');
  git(repoDir, 'add', 'app.txt');
  git(repoDir, 'commit', '-m', 'Commit A');
  const commitA = git(repoDir, 'rev-parse', 'HEAD');
  return { repoDir, commitA };
}

function makeCommit(repoDir: string, file: string, content: string, message: string): string {
  fs.writeFileSync(path.join(repoDir, file), content, 'utf8');
  git(repoDir, 'add', file);
  git(repoDir, 'commit', '-m', message);
  return git(repoDir, 'rev-parse', 'HEAD');
}

function makeManifest(opts: {
  repoRel?: string;
  commit?: string;
  includeSource?: boolean;
  locale?: 'es' | 'en';
  repName?: string;
  docs?: Array<{ type: string; version?: string; status?: string }>;
}): string {
  const locale = opts.locale ?? 'es';
  const repoRel = (opts.repoRel ?? '../..').replace(/\\/g, '/');
  const repName = opts.repName ?? 'Carlos Ruiz';
  const docs = opts.docs ?? [{ type: 'informe-verificacion', version: '1.0', status: 'draft' }];
  const sourceBlock =
    opts.includeSource === false
      ? ''
      : `  source:\n    repo: "${repoRel}"\n    commit: "${opts.commit ?? ''}"\n    branch: main\n`;
  const docsLines = docs
    .map(
      (d) =>
        `  - { type: ${d.type}, version: "${d.version ?? '1.0'}", status: ${d.status ?? 'draft'} }`,
    )
    .join('\n');

  return `locale: ${locale}
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: TEST
  product:
    name: "Sistema Demo"
    version: "1.0"
${sourceBlock}  client:
    organization: "Cliente S.A."
    representative:
      name: "${repName}"
      role: "Gerente"
  approver:
    name: "Ana Pérez"
    role: "Directora"
  provider:
    name: "Equipo Dev"
    members: ["Dev Uno"]
  contacts:
    - role: "Soporte"
      name: "Luis Torres"
      phone: "+51 999 000 111"
      email: "soporte@example.com"
  dates:
    delivery: 2026-12-18
  technicalDeliverables:
    - name: "Código fuente"
      detail: "Rama main"
documents:
${docsLines}
`;
}

function writeResult(
  pkgDir: string,
  name: string,
  commit: string,
  dirty = false,
): string {
  const resultsDir = path.join(pkgDir, 'results');
  fs.mkdirSync(resultsDir, { recursive: true });
  const filePath = path.join(resultsDir, `${name}.json`);
  fs.writeFileSync(
    filePath,
    JSON.stringify(
      {
        name,
        sourceFile: 'junit.xml',
        format: 'junit',
        total: 10,
        passed: 10,
        failed: 0,
        skipped: 0,
        commit,
        dirty,
        importedAt: '2026-12-18T12:00:00.000Z',
        runner: 'handover test',
      },
      null,
      2,
    ),
    'utf8',
  );
  return filePath;
}

function writeFindings(pkgDir: string, yamlContent: string): string {
  const fp = path.join(pkgDir, 'findings.yaml');
  fs.writeFileSync(fp, yamlContent, 'utf8');
  return fp;
}

async function buildPackage(pkgDir: string): Promise<void> {
  const io = createCaptureIo();
  const code = await runCli(['build', '--all', '--no-pdf', '--dir', pkgDir], { io: io.io });
  expect(code, `build failed:\n${io.errors.join('\n')}`).toBe(0);
}

function bumpMtime(filePath: string, deltaSeconds = 5): void {
  const stat = fs.statSync(filePath);
  const newTime = new Date(stat.mtimeMs + deltaSeconds * 1000);
  fs.utimesSync(filePath, newTime, newTime);
}

function parseJsonIssues(logs: string[]): CheckIssue[] {
  const raw = logs.join('\n');
  return JSON.parse(raw) as CheckIssue[];
}

const CLEAN_DOC_MD = `# Informe de verificación

## 1. Resumen

Sistema {{product.name}} versión {{product.version}}, commit {{source.commit}}.

[[HALLAZGOS]]

[[PRUEBAS]]
`;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('handover check', () => {
  it('passes cleanly (0 errors, 0 warnings) for a consistent built package', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');
    fs.writeFileSync(path.join(docDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');
    writeResult(pkgDir, 'backend', commitA.slice(0, 7), false); // short SHA matches full SHA
    writeFindings(
      pkgDir,
      `- id: H-001
  title: "Error corregido en commit entregado"
  severity: high
  where: "API"
  found: { date: 2026-12-16, by: manual-usuario }
  status: fixed
  fix: { ref: "PR #1", commit: "${commitA.slice(0, 7)}" }
`,
    );

    await buildPackage(pkgDir);

    // Sin PDF, --final falla con pdf-missing (el motor PDF no es parte de esta prueba).
    const missing = createCaptureIo();
    expect(await runCli(['check', '--final', '--dir', pkgDir], { io: missing.io })).toBe(1);
    expect(missing.errors.join('\n')).toContain('pdf-missing');
    // The totals and per-code counts are printed first and again at the very end.
    const summaries = missing.logs.filter((l) => /\d+ errores, \d+ avisos/.test(l));
    expect(summaries).toHaveLength(2);
    expect(missing.logs[missing.logs.length - 1]).toContain('pdf-missing 1');
    expect(missing.logs[missing.logs.length - 2]).toBe(summaries[1]);
    for (const f of fs.readdirSync(path.join(docDir, 'dist'))) {
      if (f.endsWith('.docx')) {
        fs.writeFileSync(path.join(docDir, 'dist', f.replace(/\.docx$/, '.pdf')), '%PDF-1.4');
      }
    }

    const io = createCaptureIo();
    const code = await runCli(['check', '--final', '--dir', pkgDir], { io: io.io });
    expect(code).toBe(0);
    expect(io.errors).toHaveLength(0);
    expect(io.warns).toHaveLength(0);
    expect(io.logs).toContain('0 errores, 0 avisos');
  });

  it('Rule 1 & 2: detects missing commit, non-git repo, omitted source, and HEAD differing from delivered commit', async () => {
    // Non-git repo
    const nonGitDir = makeTempDir('handover-nongit-');
    const docDir = path.join(nonGitDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(nonGitDir, 'handover.yaml'),
      makeManifest({ repoRel: '.', commit: 'deadbeef' }),
      'utf8',
    );
    fs.writeFileSync(path.join(docDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');
    await buildPackage(nonGitDir);

    const nonGitIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', nonGitDir], { io: nonGitIo.io })).toBe(1);
    const nonGitIssues = parseJsonIssues(nonGitIo.logs);
    expect(nonGitIssues.some((i) => i.code === 'source-repo-not-git' && i.level === 'error')).toBe(true);

    // Omitted source
    fs.writeFileSync(
      path.join(nonGitDir, 'handover.yaml'),
      makeManifest({ includeSource: false }),
      'utf8',
    );
    const noSrcIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', nonGitDir], { io: noSrcIo.io })).toBe(1);
    expect(parseJsonIssues(noSrcIo.logs).some((i) => i.code === 'source-commit-missing')).toBe(true);

    // Missing commit + HEAD differs warning
    const { repoDir, commitA } = initGitRepo();
    const commitB = makeCommit(repoDir, 'app.txt', 'v2\n', 'Commit B');
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const pkgDocDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(pkgDocDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: '0000000' }), 'utf8');
    fs.writeFileSync(path.join(pkgDocDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');
    fs.writeFileSync(path.join(pkgDir, 'findings.yaml'), '[]\n', 'utf8');
    await buildPackage(pkgDir);

    const badCommitIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: badCommitIo.io })).toBe(1);
    expect(parseJsonIssues(badCommitIo.logs).some((i) => i.code === 'source-commit-not-found')).toBe(true);

    // The untouched template value is not a wrong commit: it says when to set it
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: '<commit>' }), 'utf8');
    const unsetIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: unsetIo.io })).toBe(1);
    expect(parseJsonIssues(unsetIo.logs).find((i) => i.code === 'source-commit-not-found')!.message).toContain('handover set-commit');

    // Deliver commitA while HEAD is commitB -> warning with both short SHAs, exit 0
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');
    await buildPackage(pkgDir);

    const headIo = createCaptureIo();
    expect(await runCli(['check', '--dir', pkgDir], { io: headIo.io })).toBe(0);
    const warnText = headIo.warns.join('\n');
    expect(warnText).toContain('head-differs-from-delivered');
    expect(warnText).toContain(commitB.slice(0, 7));
    expect(warnText).toContain(commitA.slice(0, 7));
    expect(headIo.logs).toContain('0 errores, 1 avisos');
  });

  it('Rule 3 (spec §1 Lomas): errors when results were imported at commit A while manifest delivers commit B, or when dirty=true', async () => {
    const { repoDir, commitA } = initGitRepo();
    const commitB = makeCommit(repoDir, 'app.txt', 'v2\n', 'Commit B');

    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitB }), 'utf8');
    fs.writeFileSync(path.join(docDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');

    // Imported at commit A (stale) + dirty result with dirtyFiles + invalid JSON
    writeResult(pkgDir, 'backend', commitA, false);
    fs.mkdirSync(path.join(pkgDir, 'results'), { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'results', 'e2e.json'),
      JSON.stringify({
        name: 'e2e',
        sourceFile: 'junit.xml',
        format: 'junit',
        total: 10,
        passed: 10,
        failed: 0,
        skipped: 0,
        commit: commitB,
        dirty: true,
        dirtyFiles: ['src/app.ts', 'src/login.ts'],
        importedAt: '2026-12-18T12:00:00.000Z',
      }),
      'utf8',
    );
    fs.writeFileSync(path.join(pkgDir, 'results', 'broken.json'), '{not-json', 'utf8');

    await buildPackage(pkgDir).catch(() => {
      // build may fail due to broken.json; check should still report it cleanly
    });

    const io = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: io.io })).toBe(1);
    const issues = parseJsonIssues(io.logs);

    expect(
      issues.some(
        (i) =>
          i.code === 'result-commit-mismatch' &&
          i.level === 'error' &&
          i.file === 'results/backend.json' &&
          i.message.includes(commitA.slice(0, 7)) &&
          i.message.includes(commitB.slice(0, 7)),
      ),
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.code === 'result-dirty' &&
          i.level === 'error' &&
          i.file === 'results/e2e.json' &&
          i.message.includes('src/app.ts') &&
          i.message.includes('src/login.ts'),
      ),
    ).toBe(true);
    expect(
      issues.some(
        (i) => i.code === 'result-invalid' && i.file === 'results/broken.json',
      ),
    ).toBe(true);
  });

  it('Rule 4 (spec §1 GRUTA): errors when a fixed finding commit is on an unmerged branch, unknown, or missing', async () => {
    const { repoDir, commitA } = initGitRepo();
    const defaultBranch = git(repoDir, 'rev-parse', '--abbrev-ref', 'HEAD');

    // Create fix commit on a side branch NOT merged into defaultBranch
    git(repoDir, 'checkout', '-b', 'fix/unmerged');
    const unmergedFix = makeCommit(repoDir, 'fix.txt', 'fixed\n', 'Fix on side branch');

    // Switch back and advance delivered commit
    git(repoDir, 'checkout', defaultBranch);
    const deliveredCommit = makeCommit(repoDir, 'main.txt', 'delivered\n', 'Delivered commit');

    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({ commit: deliveredCommit }),
      'utf8',
    );
    fs.writeFileSync(path.join(docDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');

    writeFindings(
      pkgDir,
      `- id: H-001
  title: "En rama no fusionada"
  severity: high
  where: "App"
  found: { date: 2026-12-16 }
  status: fixed
  fix: { ref: "PR #99", commit: "${unmergedFix}" }
- id: H-002
  title: "Ancestro válido"
  severity: low
  where: "App"
  found: { date: 2026-12-16 }
  status: fixed
  fix: { ref: "PR #1", commit: "${commitA}" }
- id: H-003
  title: "Commit inexistente"
  severity: medium
  where: "App"
  found: { date: 2026-12-16 }
  status: fixed
  fix: { ref: "PR #2", commit: "deadbeef1234" }
`,
    );
    await buildPackage(pkgDir);

    const io = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: io.io })).toBe(1);
    const issues = parseJsonIssues(io.logs);

    expect(
      issues.some(
        (i) =>
          i.code === 'finding-fix-not-in-delivery' &&
          i.level === 'error' &&
          i.area === 'findings' &&
          i.message.includes('H-001'),
      ),
    ).toBe(true);
    expect(issues.some((i) => i.message.includes('H-002'))).toBe(false);
    expect(
      issues.some(
        (i) =>
          i.code === 'finding-fix-commit-unknown' &&
          i.level === 'error' &&
          i.message.includes('H-003'),
      ),
    ).toBe(true);

    // Missing fix.commit on a fixed finding (caught even though loadFindings rejects it)
    writeFindings(
      pkgDir,
      `- id: H-004
  title: "Sin fix.commit"
  severity: high
  where: "App"
  found: { date: 2026-12-16 }
  status: fixed
  fix: { ref: "PR #4" }
`,
    );
    const missingIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: missingIo.io })).toBe(1);
    const missingIssues = parseJsonIssues(missingIo.logs);
    expect(
      missingIssues.some(
        (i) =>
          i.code === 'finding-fix-commit-missing' &&
          i.level === 'error' &&
          i.area === 'findings' &&
          i.file === 'findings.yaml' &&
          i.message.includes('H-004'),
      ),
    ).toBe(true);
  });

  it('Rule 5: detects missing directory, never built output, and stale output after touching a source', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const ivfDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(ivfDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({
        commit: commitA,
        docs: [
          { type: 'informe-verificacion', version: '1.0', status: 'draft' },
          { type: 'acta-entrega', version: '1.0', status: 'draft' },
        ],
      }),
      'utf8',
    );
    fs.writeFileSync(path.join(ivfDir, 'manual.md'), CLEAN_DOC_MD, 'utf8');

    // Before build: ivf never built (warning for draft, error with --final), acta-entrega dir missing (error)
    const beforeIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: beforeIo.io })).toBe(1);
    const beforeIssues = parseJsonIssues(beforeIo.logs);
    expect(
      beforeIssues.some(
        (i) => i.code === 'doc-not-built' && i.level === 'warning' && i.area === 'informe-verificacion',
      ),
    ).toBe(true);
    expect(beforeIssues.some((i) => i.code === 'doc-dir-missing' && i.area === 'acta-entrega')).toBe(true);

    // Create acta-entrega and build both
    const aeDir = path.join(pkgDir, 'documents', 'acta-entrega');
    fs.mkdirSync(aeDir, { recursive: true });
    fs.writeFileSync(path.join(aeDir, 'manual.md'), '# Acta\n\n## 1. Resumen\n\nOk.\n', 'utf8');
    await buildPackage(pkgDir);

    // Modify markdown source -> stale (warning for draft, exit 0)
    fs.appendFileSync(path.join(ivfDir, 'manual.md'), '\nCambio.\n', 'utf8');
    const staleMdIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: staleMdIo.io })).toBe(0);
    expect(
      parseJsonIssues(staleMdIo.logs).some(
        (i) =>
          i.code === 'doc-stale' &&
          i.level === 'warning' &&
          i.area === 'informe-verificacion' &&
          i.message.includes('handover build informe-verificacion'),
      ),
    ).toBe(true);

    // With --final -> stale is an error (exit 1)
    const staleFinalIo = createCaptureIo();
    expect(await runCli(['check', '--final', '--json', '--dir', pkgDir], { io: staleFinalIo.io })).toBe(1);
    expect(
      parseJsonIssues(staleFinalIo.logs).some(
        (i) =>
          i.code === 'doc-stale' &&
          i.level === 'error' &&
          i.area === 'informe-verificacion',
      ),
    ).toBe(true);

    // With doc status: final (without --final) -> stale is an error (exit 1)
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({
        commit: commitA,
        docs: [
          { type: 'informe-verificacion', version: '1.0', status: 'final' },
          { type: 'acta-entrega', version: '1.0', status: 'review' },
        ],
      }),
      'utf8',
    );
    const staleDocFinalIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: staleDocFinalIo.io })).toBe(1);
    const staleIssues = parseJsonIssues(staleDocFinalIo.logs);
    expect(
      staleIssues.some(
        (i) => i.code === 'doc-stale' && i.level === 'error' && i.area === 'informe-verificacion',
      ),
    ).toBe(true);
    expect(
      staleIssues.some(
        (i) => i.code === 'doc-stale' && i.level === 'warning' && i.area === 'acta-entrega',
      ),
    ).toBe(true);

    // Verify stale output path matches current version filename
    const pkg = loadPackage(pkgDir);
    const outFile = getDocumentOutputFilename(pkg.documents[0], pkg.mode);
    expect(staleIssues.some((i) => i.file?.endsWith(outFile))).toBe(true);
  });

  it('Rules 6, 9, 10: catches unresolved vars, unknown blocks, lint issues prefixed with doc type, and unknown H-0xx refs', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');
    writeFindings(
      pkgDir,
      `- id: H-001
  title: "Hallazgo real"
  severity: low
  where: "Web"
  found: { date: 2026-12-16 }
  status: open
`,
    );
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      [
        '# Informe',
        '',
        '## 1. Resumen',
        '',
        'Variable rota: {{no.existe}}',
        '[[BLOQUE_DESCONOCIDO]]',
        'Hallazgo real H-001 e inexistente H-099.',
        '```md',
        'Ejemplo ignorado: H-088',
        '```',
        '<!-- Comentario ignorado: H-077 -->',
        '![Falta](assets/nope.png)',
      ].join('\n'),
      'utf8',
    );

    const io = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: io.io })).toBe(1);
    const issues = parseJsonIssues(io.logs);

    expect(
      issues.some((i) => i.code === 'unresolved-variable' && i.level === 'error' && i.line === 5),
    ).toBe(true);
    expect(
      issues.some((i) => i.code === 'invalid-block' && i.level === 'error' && i.line === 6),
    ).toBe(true);
    expect(
      issues.some(
        (i) =>
          i.code === 'unknown-finding-ref' &&
          i.level === 'error' &&
          i.line === 7 &&
          i.message.includes('H-099'),
      ),
    ).toBe(true);
    expect(issues.some((i) => i.message.includes('H-001') && i.code === 'unknown-finding-ref')).toBe(false);
    expect(issues.some((i) => i.message.includes('H-088'))).toBe(false);
    expect(issues.some((i) => i.message.includes('H-077'))).toBe(false);
    expect(
      issues.some(
        (i) =>
          i.code === 'missing-image' &&
          i.level === 'error' &&
          i.message.startsWith('[informe-verificacion] '),
      ),
    ).toBe(true);
  });

  it('Rules 7 & 8: elevates placeholders and open blockers to errors with --final, and errors without --final for final docs', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({ commit: commitA, repName: '<Representante>' }),
      'utf8',
    );
    writeFindings(
      pkgDir,
      `- id: H-001
  title: "Fallo crítico"
  severity: blocker
  where: "Login"
  found: { date: 2026-12-16 }
  status: open
- id: H-002
  title: "Detalle menor"
  severity: high
  where: "Perfil"
  found: { date: 2026-12-16 }
  status: open
`,
    );
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      '# Informe\n\n## 1. Resumen\n\nPendiente: [por confirmar], por confirmar, TODO, TBD, <valor>.\n',
      'utf8',
    );
    await buildPackage(pkgDir);

    // Draft doc without --final: all warnings, exit 0
    const draftIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: draftIo.io })).toBe(0);
    const draftIssues = parseJsonIssues(draftIo.logs);
    expect(draftIssues.some((i) => i.code === 'manifest-placeholder' && i.level === 'warning')).toBe(true);
    expect(draftIssues.some((i) => i.code === 'unresolved-marker' && i.level === 'warning')).toBe(true);
    expect(draftIssues.some((i) => i.code === 'template-placeholder' && i.level === 'warning')).toBe(true);
    expect(
      draftIssues.some(
        (i) => i.code === 'blocker-finding-open' && i.level === 'warning' && i.message.includes('H-001'),
      ),
    ).toBe(true);
    expect(draftIssues.some((i) => i.code === 'blocker-finding-open' && i.message.includes('H-002'))).toBe(false);

    // Draft doc WITH --final: all elevated to error, exit 1
    const finalFlagIo = createCaptureIo();
    expect(await runCli(['check', '--final', '--json', '--dir', pkgDir], { io: finalFlagIo.io })).toBe(1);
    const finalFlagIssues = parseJsonIssues(finalFlagIo.logs);
    expect(finalFlagIssues.some((i) => i.code === 'manifest-placeholder' && i.level === 'error')).toBe(true);
    expect(finalFlagIssues.some((i) => i.code === 'unresolved-marker' && i.level === 'error')).toBe(true);
    expect(finalFlagIssues.some((i) => i.code === 'template-placeholder' && i.level === 'error')).toBe(true);
    expect(finalFlagIssues.some((i) => i.code === 'blocker-finding-open' && i.level === 'error')).toBe(true);

    // Final doc WITHOUT --final: placeholders error, open blocker stays warning
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({
        commit: commitA,
        repName: '<Representante>',
        docs: [{ type: 'informe-verificacion', version: '1.0', status: 'final' }],
      }),
      'utf8',
    );
    await buildPackage(pkgDir);

    const finalDocIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: finalDocIo.io })).toBe(1);
    const finalDocIssues = parseJsonIssues(finalDocIo.logs);
    expect(finalDocIssues.some((i) => i.code === 'manifest-placeholder' && i.level === 'error')).toBe(true);
    expect(finalDocIssues.some((i) => i.code === 'unresolved-marker' && i.level === 'error')).toBe(true);
    expect(finalDocIssues.some((i) => i.code === 'template-placeholder' && i.level === 'error')).toBe(true);
    expect(finalDocIssues.some((i) => i.code === 'blocker-finding-open' && i.level === 'warning')).toBe(true);
  });

  it('orders errors before warnings in human output, validates --json shape, and shows counts in status', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({ commit: commitA, repName: '<Por llenar>' }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      '# Informe\n\n## 1. Resumen\n\nRef rota H-999.\n',
      'utf8',
    );

    const humanIo = createCaptureIo();
    expect(await runCli(['check', '--dir', pkgDir], { io: humanIo.io })).toBe(1);
    expect(humanIo.logs[0]).toMatch(/^\d+ errores, \d+ avisos$/);
    // Errors are printed to io.error; warnings to io.warn
    expect(humanIo.errors.length).toBeGreaterThan(0);
    expect(humanIo.warns.length).toBeGreaterThan(0);

    const jsonIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: jsonIo.io })).toBe(1);
    const parsed = parseJsonIssues(jsonIo.logs);
    expect(Array.isArray(parsed)).toBe(true);
    for (const item of parsed) {
      expect(typeof item.code).toBe('string');
      expect(item.level === 'error' || item.level === 'warning').toBe(true);
      expect(typeof item.area).toBe('string');
      expect(typeof item.message).toBe('string');
      if (item.file !== undefined) expect(typeof item.file).toBe('string');
      if (item.line !== undefined) expect(typeof item.line).toBe('number');
    }

    // handover status includes quick check counts line
    const statusIo = createCaptureIo();
    expect(await runCli(['status', '--dir', pkgDir], { io: statusIo.io })).toBe(0);
    expect(statusIo.logs.some((l) => /Verificación: \d+ errores, \d+ avisos/.test(l))).toBe(true);
  });

  it('groups template-placeholder and unresolved-marker warnings per file in human output while keeping --verbose, --json, and --final individual', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      [
        '# Informe',
        '',
        '## 1. Resumen',
        '',
        'Primero <uno> y segundo <dos>.',
        'Tercero <tres>.',
        'Cuarto <cuatro>.',
        'Marca [por confirmar] uno.',
        'Marca [por confirmar] dos.',
        'Marca [por confirmar] tres.',
        'Marca [por confirmar] cuatro.',
      ].join('\n'),
      'utf8',
    );
    await buildPackage(pkgDir);

    // Default human check output: 1 grouped warning per code for the file, showing count and examples with lines
    const groupedIo = createCaptureIo();
    expect(await runCli(['check', '--dir', pkgDir], { io: groupedIo.io })).toBe(0);
    const tpLines = groupedIo.warns.filter((w) => w.includes('[template-placeholder]'));
    const umLines = groupedIo.warns.filter((w) => w.includes('[unresolved-marker]'));
    expect(tpLines).toHaveLength(1);
    expect(tpLines[0]).toContain('4 marcadores de plantilla sin completar');
    expect(tpLines[0]).toContain('línea 5 "<uno>"');
    expect(tpLines[0]).toContain('línea 5 "<dos>"');
    expect(tpLines[0]).toContain('línea 6 "<tres>"');
    // Four placeholders: hiding a single one would save nothing, so all are listed.
    expect(tpLines[0]).toContain('línea 7 "<cuatro>"');
    expect(umLines).toHaveLength(1);
    expect(umLines[0]).toContain('4 marcadores que no dicen qué falta');
    expect(umLines[0]).toContain('línea 8 "[por confirmar]"');
    expect(umLines[0]).toContain('línea 9 "[por confirmar]"');
    expect(umLines[0]).toContain('línea 10 "[por confirmar]"');
    expect(umLines[0]).toContain('línea 11 "[por confirmar]"'); // up to 5 locations are listed
    expect(groupedIo.logs[0]).toBe('0 errores, 8 avisos');

    // --verbose prints every individual warning
    const verboseIo = createCaptureIo();
    expect(await runCli(['check', '--verbose', '--dir', pkgDir], { io: verboseIo.io })).toBe(0);
    expect(verboseIo.warns.filter((w) => w.includes('[template-placeholder]'))).toHaveLength(4);
    expect(verboseIo.warns.filter((w) => w.includes('[unresolved-marker]'))).toHaveLength(4);

    // --json stays complete (one issue per occurrence)
    const jsonIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: jsonIo.io })).toBe(0);
    const jsonIssues = parseJsonIssues(jsonIo.logs);
    expect(jsonIssues.filter((i) => i.code === 'template-placeholder')).toHaveLength(4);
    expect(jsonIssues.filter((i) => i.code === 'unresolved-marker')).toHaveLength(4);

    // --final keeps error-level placeholders and markers individual even without --verbose
    const finalIo = createCaptureIo();
    expect(await runCli(['check', '--final', '--dir', pkgDir], { io: finalIo.io })).toBe(1);
    expect(finalIo.errors.filter((e) => e.includes('[template-placeholder]'))).toHaveLength(4);
    expect(finalIo.errors.filter((e) => e.includes('[unresolved-marker]'))).toHaveLength(4);

    // status: final doc without --final also keeps error-level placeholders and markers individual
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      makeManifest({
        commit: commitA,
        docs: [{ type: 'informe-verificacion', version: '1.0', status: 'final' }],
      }),
      'utf8',
    );
    await buildPackage(pkgDir);
    const finalStatusIo = createCaptureIo();
    expect(await runCli(['check', '--dir', pkgDir], { io: finalStatusIo.io })).toBe(1);
    expect(finalStatusIo.errors.filter((e) => e.includes('[template-placeholder]'))).toHaveLength(4);
    expect(finalStatusIo.errors.filter((e) => e.includes('[unresolved-marker]'))).toHaveLength(4);
  });

  it('F1: detects unresolved markers in delivery and documents[] (title, audience)', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(
      path.join(pkgDir, 'handover.yaml'),
      `locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
delivery:
  codePrefix: TEST
  product:
    name: "Sistema TODO"
    version: "1.0"
  source:
    repo: "../.."
    commit: "${commitA}"
  client:
    organization: "Cliente [por confirmar]"
    representative:
      name: "Nombre por confirmar"
      role: "TBD"
  provider:
    name: "Equipo Dev"
    members: []
  dates:
    delivery: 2026-12-18
documents:
  - type: informe-verificacion
    version: "1.0"
    status: draft
    title: "Informe <Titulo>"
    audience: "Área TBD"
`,
      'utf8',
    );
    fs.writeFileSync(path.join(docDir, 'manual.md'), '# Informe\n\n## 1. Resumen\n\nOk.\n', 'utf8');
    await buildPackage(pkgDir);

    const draftIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: draftIo.io })).toBe(0);
    const draftIssues = parseJsonIssues(draftIo.logs).filter((i) => i.code === 'manifest-placeholder');
    expect(draftIssues.every((i) => i.level === 'warning')).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('delivery.product.name') && i.message.includes('TODO'))).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('delivery.client.organization') && i.message.includes('[por confirmar]'))).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('delivery.client.representative.name') && i.message.includes('por confirmar'))).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('delivery.client.representative.role') && i.message.includes('TBD'))).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('documents[0].title') && i.message.includes('<Titulo>'))).toBe(true);
    expect(draftIssues.some((i) => i.message.includes('documents[0].audience') && i.message.includes('TBD'))).toBe(true);

    const finalIo = createCaptureIo();
    expect(await runCli(['check', '--final', '--json', '--dir', pkgDir], { io: finalIo.io })).toBe(1);
    const finalIssues = parseJsonIssues(finalIo.logs).filter((i) => i.code === 'manifest-placeholder');
    expect(finalIssues.length).toBe(draftIssues.length);
    expect(finalIssues.every((i) => i.level === 'error')).toBe(true);
  });

  it('F4: reports all findings schema problems alongside missing fix.commit and still validates valid entries', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    fs.mkdirSync(docDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');
    fs.writeFileSync(
      path.join(docDir, 'manual.md'),
      '# Informe\n\n## 1. Resumen\n\nVer H-001 y H-999.\n',
      'utf8',
    );
    await buildPackage(pkgDir);
    writeFindings(
      pkgDir,
      `- id: H-001
  title: "Bloqueante abierto"
  severity: blocker
  where: "Login"
  found: { date: 2026-12-16 }
  status: open
- id: H-002
  title: "Severidad mala"
  severity: critical
  where: "Perfil"
  found: { date: 2026-12-16 }
  status: open
- id: H-004
  title: "Sin fix.commit"
  severity: high
  where: "App"
  found: { date: 2026-12-16 }
  status: fixed
  fix: { ref: "PR #4" }
`,
    );

    const io = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: io.io })).toBe(1);
    const issues = parseJsonIssues(io.logs);

    expect(issues.some((i) => i.code === 'finding-fix-commit-missing' && i.message.includes('H-004'))).toBe(true);
    expect(issues.some((i) => i.code === 'findings-invalid' && i.message.includes('severity'))).toBe(true);
    expect(issues.some((i) => i.code === 'blocker-finding-open' && i.message.includes('H-001'))).toBe(true);
    expect(issues.some((i) => i.code === 'unknown-finding-ref' && i.message.includes('H-999'))).toBe(true);
    expect(issues.some((i) => i.code === 'unknown-finding-ref' && i.message.includes('H-001'))).toBe(false);
  });

  it('F5: tracks build input sha256 hashes including resolved figures outside assets/, deletions, and new numbered .md files', async () => {
    const { repoDir, commitA } = initGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');
    const docDir = path.join(pkgDir, 'documents', 'informe-verificacion');
    const sharedDir = path.join(pkgDir, 'shared');
    fs.mkdirSync(docDir, { recursive: true });
    fs.mkdirSync(sharedDir, { recursive: true });
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), makeManifest({ commit: commitA }), 'utf8');

    // Minimal valid 1x1 PNG
    const png1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const png2 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const externalImg = path.join(sharedDir, 'diagram.png');
    fs.writeFileSync(externalImg, png1);

    fs.writeFileSync(
      path.join(docDir, '01-intro.md'),
      '# Informe\n\n## 1. Resumen\n\n![Diagrama](../../shared/diagram.png)\n',
      'utf8',
    );
    fs.writeFileSync(path.join(docDir, '02-detalle.md'), '## 2. Detalle\n\nTexto.\n', 'utf8');
    await buildPackage(pkgDir);

    const pkg = loadPackage(pkgDir);
    const outFile = getDocumentOutputFilename(pkg.documents[0], pkg.mode);
    const outPath = path.join(docDir, 'dist', outFile);
    const newInputsPath = path.join(docDir, 'dist', '.build', `${outFile}.inputs.json`);
    expect(fs.existsSync(newInputsPath)).toBe(true);
    expect(fs.existsSync(`${outPath}.inputs.json`)).toBe(false);

    // Touching file without changing bytes is NOT stale (hashes decide)
    bumpMtime(path.join(docDir, '01-intro.md'));
    const touchIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: touchIo.io })).toBe(0);
    expect(parseJsonIssues(touchIo.logs).some((i) => i.code === 'doc-stale')).toBe(false);

    // Legacy location (<outPath>.inputs.json) is still read for compatibility
    const legacyInputsPath = `${outPath}.inputs.json`;
    fs.renameSync(newInputsPath, legacyInputsPath);
    const legacyTouchIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: legacyTouchIo.io })).toBe(0);
    expect(parseJsonIssues(legacyTouchIo.logs).some((i) => i.code === 'doc-stale')).toBe(false);
    fs.unlinkSync(legacyInputsPath);
    await buildPackage(pkgDir);

    // Modifying figure image outside assets/ -> stale (warning for draft, error with --final)
    fs.writeFileSync(externalImg, png2);
    const modImgIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: modImgIo.io })).toBe(0);
    expect(
      parseJsonIssues(modImgIo.logs).some(
        (i) => i.code === 'doc-stale' && i.level === 'warning' && i.message.includes('shared/diagram.png'),
      ),
    ).toBe(true);

    // Rebuild, then delete numbered .md -> stale
    await buildPackage(pkgDir);
    const part2 = path.join(docDir, '02-detalle.md');
    fs.unlinkSync(part2);
    const delMdIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: delMdIo.io })).toBe(0);
    expect(
      parseJsonIssues(delMdIo.logs).some(
        (i) => i.code === 'doc-stale' && i.level === 'warning' && i.message.includes('02-detalle.md'),
      ),
    ).toBe(true);

    // Rebuild, then add a new numbered .md -> stale
    await buildPackage(pkgDir);
    fs.writeFileSync(path.join(docDir, '03-extra.md'), '## 3. Extra\n\nNuevo.\n', 'utf8');
    const addMdIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: addMdIo.io })).toBe(0);
    expect(
      parseJsonIssues(addMdIo.logs).some(
        (i) => i.code === 'doc-stale' && i.level === 'warning' && i.message.includes('03-extra.md'),
      ),
    ).toBe(true);

    // Rebuild, then delete external figure image -> stale
    await buildPackage(pkgDir);
    fs.unlinkSync(externalImg);
    const delImgIo = createCaptureIo();
    expect(await runCli(['check', '--json', '--dir', pkgDir], { io: delImgIo.io })).toBe(1);
    expect(
      parseJsonIssues(delImgIo.logs).some(
        (i) => i.code === 'doc-stale' && i.level === 'warning' && i.message.includes('shared/diagram.png'),
      ),
    ).toBe(true);
  });
});
