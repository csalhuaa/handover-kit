import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { loadDocumentSource, prepareDocument } from '../src/document.js';
import { loadPackage } from '../src/manifest.js';
import { importTestResults } from '../src/results.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-tpl-'): string {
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
  const repoDir = makeTempDir('handover-tpl-git-');
  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: repoDir, stdio: 'ignore' });
  fs.writeFileSync(path.join(repoDir, 'README.md'), '# Sample repo\n', 'utf8');
  execFileSync('git', ['add', 'README.md'], { cwd: repoDir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'Initial commit'], { cwd: repoDir, stdio: 'ignore' });
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: repoDir,
    encoding: 'utf8',
  }).trim();
  return { repoDir, commit };
}

async function readDocxText(docxPath: string): Promise<string> {
  const buffer = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml')!.async('string');
  return xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('core document templates', () => {
  it('handover new copies every template (including all numbered files of manual-despliegue) and lint reports 0 errors', async () => {
    const dir = makeTempDir();

    const initIo = createCaptureIo();
    expect(await runCli(['init', '--dir', dir], { io: initIo.io })).toBe(0);

    for (const type of ['manual-despliegue', 'informe-verificacion', 'acta-entrega'] as const) {
      const newIo = createCaptureIo();
      expect(await runCli(['new', type, '--dir', dir], { io: newIo.io })).toBe(0);
    }

    const mdDir = path.join(dir, 'documents', 'manual-despliegue');
    const mdFiles = fs.readdirSync(mdDir).filter((f) => f.endsWith('.md')).sort();
    expect(mdFiles).toEqual([
      '00-portada.md',
      '01-introduccion-y-arquitectura.md',
      '02-configuracion.md',
      '03-despliegue-y-puesta-en-marcha.md',
      '04-operacion-y-respaldos.md',
      '05-seguridad-problemas-y-anexos.md',
    ]);

    expect(
      fs.existsSync(path.join(dir, 'documents', 'informe-verificacion', 'manual.md')),
    ).toBe(true);
    expect(
      fs.existsSync(path.join(dir, 'documents', 'acta-entrega', 'manual.md')),
    ).toBe(true);

    const lintIo = createCaptureIo();
    const lintCode = await runCli(['lint', '--dir', dir, '--refs'], { io: lintIo.io });
    expect(lintIo.errors).toEqual([]);
    expect(lintCode).toBe(0);

    // No broken cross-references or missing procedure blocks in any of the new templates
    expect(lintIo.warns.filter((w) => w.includes('broken-reference'))).toEqual([]);
    expect(lintIo.warns.filter((w) => w.includes('procedure-missing-block'))).toEqual([]);
    expect(lintIo.warns.filter((w) => w.includes('heading-numbering'))).toEqual([]);
  });

  it('the acta-entrega template writes the client tax id and address from the manifest', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'acta-entrega', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    const manual = fs.readFileSync(path.join(dir, 'documents', 'acta-entrega', 'manual.md'), 'utf8');
    expect(manual).toContain('{{client.taxId}}');
    expect(manual).toContain('{{client.address}}');
    expect(manual).not.toContain('<Identificador fiscal y domicilio legal>');
    const yaml = fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');
    expect(yaml).toContain('taxId:');
    expect(yaml).toContain('address:');
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      yaml.replace(/taxId: "[^"]*"/, 'taxId: "20123456789"').replace(/address: "[^"]*"/, 'address: "Av. Lima 123"'),
    );
    const pkg = loadPackage(dir);
    const doc = pkg.documents.find((d) => d.type === 'acta-entrega')!;
    const prepared = prepareDocument(pkg, doc, loadDocumentSource(doc.dir, doc.relDir)!, { findings: [], results: [] });
    expect(prepared.varIssues.filter((i) => i.message.includes('client.'))).toEqual([]);
    expect(prepared.resolvedMarkdown).toContain('20123456789, Av. Lima 123.');
  });

  it('builds a full core package with findings.yaml and an imported test result using --no-pdf without errors', async () => {
    const { repoDir, commit } = initTempGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');

    expect(await runCli(['init', '--dir', pkgDir], { io: createCaptureIo().io })).toBe(0);
    for (const type of ['manual-despliegue', 'informe-verificacion', 'acta-entrega'] as const) {
      expect(await runCli(['new', type, '--dir', pkgDir], { io: createCaptureIo().io })).toBe(0);
    }

    const manifest = `locale: es
brand:
  primaryColor: "#1F3A5F"
  font: Calibri
delivery:
  codePrefix: DEMO
  product:
    name: "Sistema Demo"
    version: "1.0"
  source:
    repo: ../..
    commit: "${commit}"
    branch: main
  client:
    organization: "Organización Cliente S.A."
    taxId: "20123456789"
    address: "Av. Lima 123"
    representative:
      name: "Representante Uno"
      role: "Gerente General"
  approver:
    name: "Aprobador Uno"
    role: "Jefe de Operaciones"
  provider:
    name: "Equipo de entrega"
    members:
      - "Integrante A"
      - "Integrante B"
  contacts:
    - role: "Soporte técnico"
      name: "Mesa de ayuda"
      phone: "+51 900 000 000"
      email: "soporte@example.invalid"
  environments:
    - name: "Pruebas"
      url: "https://pruebas.example.invalid"
      note: "Entorno temporal con datos ficticios"
  dates:
    delivery: 2026-12-19
    signature: 2026-12-20
  technicalDeliverables:
    - name: "Código fuente"
      detail: "Rama main, commit ${commit.slice(0, 7)}"
documents:
  - { type: manual-usuario, version: "1.0", status: draft }
  - { type: manual-despliegue, version: "1.0", status: draft }
  - { type: informe-verificacion, version: "1.0", status: draft }
  - { type: acta-entrega, version: "1.0", status: draft }
`;
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), manifest, 'utf8');

    const findingsYaml = `- id: H-001
  title: "Error de validación en formulario de registro"
  severity: high
  where: "Módulo web · Registro"
  found: { date: 2026-12-18, by: manual-usuario }
  status: fixed
  fix: { ref: "PR #12", commit: "${commit.slice(0, 7)}" }
- id: H-002
  title: "Aviso menor de sesión próxima a vencer"
  severity: low
  where: "Web · Sesión"
  found: { date: 2026-12-19, by: informe-verificacion }
  status: open
`;
    fs.writeFileSync(path.join(pkgDir, 'findings.yaml'), findingsYaml, 'utf8');

    importTestResults({
      packageDir: pkgDir,
      name: 'backend',
      filePath: path.resolve('tests/fixtures/results/junit.xml'),
      repoDir,
      locale: 'es',
      importedAt: '2026-12-19T12:00:00.000Z',
    });

    const buildIo = createCaptureIo();
    const buildCode = await runCli(['build', '--all', '--no-pdf', '--dir', pkgDir], {
      io: buildIo.io,
    });
    expect(buildIo.errors).toEqual([]);
    expect(buildCode).toBe(0);

    const mdDocx = path.join(
      pkgDir,
      'documents',
      'manual-despliegue',
      'dist',
      'DEMO-MD-001 Manual de despliegue y operación v1.0.docx',
    );
    const ivfDocx = path.join(
      pkgDir,
      'documents',
      'informe-verificacion',
      'dist',
      'DEMO-IVF-001 Informe de verificación funcional v1.0.docx',
    );
    const aeDocx = path.join(
      pkgDir,
      'documents',
      'acta-entrega',
      'dist',
      'DEMO-AE-001 Acta de entrega y conformidad v1.0.docx',
    );

    expect(fs.existsSync(mdDocx)).toBe(true);
    expect(fs.existsSync(ivfDocx)).toBe(true);
    expect(fs.existsSync(aeDocx)).toBe(true);

    const mdText = await readDocxText(mdDocx);
    expect(mdText).toContain('DEMO-MD-001');
    expect(mdText).toContain('DEMO-MU-001');
    expect(mdText).toContain('soporte@example.invalid');
    expect(mdText).toContain(commit.slice(0, 7));
    expect(mdText).toContain('https://pruebas.example.invalid');
    expect(mdText).toContain('Entorno temporal con datos ficticios');

    const ivfText = await readDocxText(ivfDocx);
    expect(ivfText).toContain('DEMO-IVF-001');
    expect(ivfText).toContain('DEMO-AE-001');
    expect(ivfText).toContain('backend');
    expect(ivfText).toContain('H-001');
    expect(ivfText).toContain('H-002');
    expect(ivfText).toContain('Integrante A');

    const aeText = await readDocxText(aeDocx);
    expect(aeText).toContain('DEMO-AE-001');
    expect(aeText).toContain('DEMO-IVF-001');
    expect(aeText).toContain('Código fuente');
    expect(aeText).toContain('backend');
    expect(aeText).toContain('H-002');
    expect(aeText).toContain('Representante Uno');
    expect(aeText).toContain('Aprobador Uno');
    expect(aeText).toContain('Integrante B');
    expect(aeText).toContain('https://pruebas.example.invalid');
    expect(aeText).toContain('Entorno temporal con datos ficticios');
  });

  it('init + new for all 11 types produces 0 lint errors, each from its own template', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);

    const withTemplateTypes = [
      'manual-despliegue',
      'informe-verificacion',
      'acta-entrega',
      'pruebas-aceptacion',
      'notas-version',
      'manual-tecnico',
      'dependencias-licencias',
      'diccionario-datos',
      'guias-rapidas',
      'guia-visual',
    ] as const;

    for (const type of withTemplateTypes) {
      const io = createCaptureIo();
      expect(await runCli(['new', type, '--dir', dir], { io: io.io })).toBe(0);
      expect(io.warns).toEqual([]);
    }

    const mtMd = fs.readFileSync(path.join(dir, 'documents', 'manual-tecnico', 'manual.md'), 'utf8');
    expect(mtMd).toContain('[[ENDPOINTS]]');
    expect(mtMd).not.toContain('## 2. Contenido');

    // manual-usuario template must not have hand-written **Clave:** cover lines
    const muMd = fs.readFileSync(path.join(dir, 'documents', 'manual-usuario', 'manual.md'), 'utf8');
    expect(muMd).not.toContain('**Código del documento:**');
    expect(muMd).not.toContain('**Dirigido a:**');

    const lintIo = createCaptureIo();
    const lintCode = await runCli(['lint', '--dir', dir], { io: lintIo.io });
    expect(lintIo.errors).toEqual([]);
    expect(lintCode).toBe(0);
    expect(lintIo.warns.filter((w) => w.includes('variable-in-code'))).toEqual([]);
  });

  it('creates pruebas-aceptacion, notas-version, and guias-rapidas, lints cleanly, and builds with manual-usuario using --no-pdf', async () => {
    const { repoDir, commit } = initTempGitRepo();
    const pkgDir = path.join(repoDir, 'docs', 'handover');

    expect(await runCli(['init', '--dir', pkgDir], { io: createCaptureIo().io })).toBe(0);
    for (const type of ['pruebas-aceptacion', 'notas-version', 'guias-rapidas'] as const) {
      const newIo = createCaptureIo();
      expect(await runCli(['new', type, '--dir', pkgDir], { io: newIo.io })).toBe(0);
      expect(newIo.warns).toEqual([]);
      expect(fs.existsSync(path.join(pkgDir, 'documents', type, 'manual.md'))).toBe(true);
    }

    const manifest = `locale: es
brand:
  primaryColor: "#1F3A5F"
  font: Calibri
delivery:
  codePrefix: DEMO
  product:
    name: "Sistema Demo"
    version: "1.0"
  source:
    repo: ../..
    commit: "${commit}"
    branch: main
  client:
    organization: "Organización Cliente S.A."
    taxId: "20123456789"
    address: "Av. Lima 123"
    representative:
      name: "Representante Uno"
      role: "Gerente General"
  approver:
    name: "Aprobador Uno"
    role: "Jefe de Operaciones"
  provider:
    name: "Equipo de entrega"
    members:
      - "Integrante A"
      - "Integrante B"
  contacts:
    - role: "Soporte técnico"
      name: "Mesa de ayuda"
      phone: "+51 900 000 000"
      email: "soporte@example.invalid"
  environments:
    - name: "Pruebas"
      url: "https://pruebas.example.invalid"
      note: "Entorno aislado con datos ficticios"
  dates:
    delivery: 2026-12-19
    signature: 2026-12-20
documents:
  - { type: manual-usuario, version: "1.0", status: draft }
  - { type: pruebas-aceptacion, version: "1.0", status: draft }
  - { type: notas-version, version: "1.0", status: draft }
  - { type: guias-rapidas, version: "1.0", status: draft }
`;
    fs.writeFileSync(path.join(pkgDir, 'handover.yaml'), manifest, 'utf8');

    const findingsYaml = `- id: H-001
  title: "Error de validación corregido"
  severity: high
  where: "Módulo web · Registro"
  found: { date: 2026-12-18, by: manual-usuario }
  status: fixed
  fix: { ref: "PR #12", commit: "${commit.slice(0, 7)}" }
- id: H-002
  title: "Aviso menor pendiente"
  severity: low
  where: "Web · Sesión"
  found: { date: 2026-12-19, by: informe-verificacion }
  status: open
`;
    fs.writeFileSync(path.join(pkgDir, 'findings.yaml'), findingsYaml, 'utf8');

    const lintIo = createCaptureIo();
    const lintCode = await runCli(['lint', '--dir', pkgDir, '--refs'], { io: lintIo.io });
    expect(lintIo.errors).toEqual([]);
    expect(lintCode).toBe(0);
    expect(lintIo.warns.filter((w) => w.includes('broken-reference'))).toEqual([]);
    expect(lintIo.warns.filter((w) => w.includes('procedure-missing-block'))).toEqual([]);
    expect(lintIo.warns.filter((w) => w.includes('heading-numbering'))).toEqual([]);
    expect(lintIo.warns.filter((w) => w.includes('variable-in-code'))).toEqual([]);

    const buildIo = createCaptureIo();
    const buildCode = await runCli(['build', '--all', '--no-pdf', '--dir', pkgDir], {
      io: buildIo.io,
    });
    expect(buildIo.errors).toEqual([]);
    expect(buildCode).toBe(0);

    const paDocx = path.join(
      pkgDir,
      'documents',
      'pruebas-aceptacion',
      'dist',
      'DEMO-PA-001 Plan y casos de pruebas de aceptación v1.0.docx',
    );
    const nvDocx = path.join(
      pkgDir,
      'documents',
      'notas-version',
      'dist',
      'DEMO-NV-001 Notas de versión v1.0.docx',
    );
    const grDocx = path.join(
      pkgDir,
      'documents',
      'guias-rapidas',
      'dist',
      'DEMO-GR-001 Guías rápidas v1.0.docx',
    );

    expect(fs.existsSync(paDocx)).toBe(true);
    expect(fs.existsSync(nvDocx)).toBe(true);
    expect(fs.existsSync(grDocx)).toBe(true);

    const paText = await readDocxText(paDocx);
    expect(paText).toContain('DEMO-PA-001');
    expect(paText).toContain('DEMO-MU-001');
    expect(paText).toContain('PA-001');
    expect(paText).toContain('H-002');
    expect(paText).toContain('Representante Uno');
    expect(paText).toContain('https://pruebas.example.invalid');

    const nvText = await readDocxText(nvDocx);
    expect(nvText).toContain('DEMO-NV-001');
    expect(nvText).toContain(commit.slice(0, 7));
    expect(nvText).toContain('Agregado');
    expect(nvText).toContain('Seguridad');
    expect(nvText).toContain('H-001');
    expect(nvText).toContain('H-002');
    expect(nvText).toContain('soporte@example.invalid');

    const grZip = await JSZip.loadAsync(fs.readFileSync(grDocx));
    const grXml = await grZip.file('word/document.xml')!.async('string');
    const grText = grXml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(grText).toContain('DEMO-GR-001');
    expect(grText).toContain('DEMO-MU-001');
    expect(grText).toContain('soporte@example.invalid');
    expect(grXml).toContain('pageBreakBefore');
  });

  it('reports actionable missing-document error in lint, build, and check (es and en) and clears after handover new', async () => {
    const dir = makeTempDir();
    expect(await runCli(['init', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'informe-verificacion', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    expect(await runCli(['new', 'acta-entrega', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    // Las plantillas ya no citan documentos que pueden faltar: la cita la escribe quien redacta.
    fs.appendFileSync(
      path.join(dir, 'documents', 'informe-verificacion', 'manual.md'),
      '\nVer {{docs.manual-despliegue.code}}.\n\nVer también {{docs.manual-despliegue.code}}.\n',
    );

    const expectedMsg =
      '"{{docs.manual-despliegue.code}}": el documento manual-despliegue no está en el paquete. Agréguelo con "handover new manual-despliegue" o quite la referencia.';

    const lintIo = createCaptureIo();
    expect(await runCli(['lint', '--dir', dir], { io: lintIo.io })).toBe(1);
    expect(
      lintIo.errors.filter((e) => e.includes('[unresolved-variable]') && e.includes(expectedMsg)),
    ).toHaveLength(2);
    expect(lintIo.warns.some((w) => w.includes('[template-placeholder]'))).toBe(true);

    const buildIo = createCaptureIo();
    expect(await runCli(['build', '--all', '--no-pdf', '--dir', dir], { io: buildIo.io })).toBe(1);
    expect(
      buildIo.errors.filter((e) => e.includes('[unresolved-variable]') && e.includes(expectedMsg)),
    ).toHaveLength(2);

    const checkIo = createCaptureIo();
    expect(await runCli(['check', '--dir', dir], { io: checkIo.io })).toBe(1);
    expect(
      checkIo.errors.filter((e) => e.includes('[unresolved-variable]') && e.includes(expectedMsg)),
    ).toHaveLength(2);

    // Adding the missing document makes lint pass with 0 errors (placeholders remain warnings)
    expect(await runCli(['new', 'manual-despliegue', '--dir', dir], { io: createCaptureIo().io })).toBe(0);
    const fixedLintIo = createCaptureIo();
    expect(await runCli(['lint', '--dir', dir], { io: fixedLintIo.io })).toBe(0);
    expect(fixedLintIo.errors).toEqual([]);
    expect(fixedLintIo.warns.some((w) => w.includes('[template-placeholder]'))).toBe(true);

    // Generic unknown variables keep the generic message, and English uses the en missing-doc message
    const enDir = makeTempDir('handover-missing-doc-en-');
    expect(await runCli(['init', '--dir', enDir], { io: createCaptureIo().io })).toBe(0);
    const manifestPath = path.join(enDir, 'handover.yaml');
    fs.writeFileSync(
      manifestPath,
      fs.readFileSync(manifestPath, 'utf8').replace('locale: es', 'locale: en'),
      'utf8',
    );
    fs.appendFileSync(
      path.join(enDir, 'documents', 'manual-usuario', 'manual.md'),
      '\n{{docs.manual-despliegue.code}}\n{{docs.manual-despliegue.bogus}}\n{{docs.no-existe.code}}\n{{foo.bar}}\n',
      'utf8',
    );
    const enLintIo = createCaptureIo();
    expect(await runCli(['lint', '--dir', enDir], { io: enLintIo.io })).toBe(1);
    expect(
      enLintIo.errors.some((e) =>
        e.includes(
          '"{{docs.manual-despliegue.code}}": document "manual-despliegue" is not in the package. Add it with "handover new manual-despliegue" or remove the reference.',
        ),
      ),
    ).toBe(true);
    expect(
      enLintIo.errors.filter((e) => e.includes('Unknown or empty variable:')).length,
    ).toBe(3);
  });
});
