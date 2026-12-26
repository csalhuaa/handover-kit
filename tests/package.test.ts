import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { ConfigError } from '../src/config.js';
import {
  applyGeneratedCover,
  buildVariableContext,
  loadDocumentSource,
  resolveVariables,
} from '../src/document.js';
import {
  addDocumentToManifest,
  buildManifestYamlFromLegacy,
  DOCUMENT_CATALOG,
  DOCUMENT_TYPES,
  documentCode,
  loadManifest,
  loadPackage,
} from '../src/manifest.js';
import { parseManual } from '../src/manual/parse.js';

const tempDirs: string[] = [];

function makeTempDir(prefix = 'handover-pkg-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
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

async function readDocxXml(docxPath: string): Promise<string> {
  const buffer = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buffer);
  return zip.file('word/document.xml')!.async('string');
}

const VALID_MANIFEST_YAML = `# Comentario superior importante
locale: es
brand:
  primaryColor: "#1F4E79"
  font: Calibri
app:
  baseUrl: http://localhost:3000
  roles:
    - id: admin
      name: Administrador
      userEnv: HANDOVER_ADMIN_USER
      passwordEnv: HANDOVER_ADMIN_PASSWORD

delivery:
  codePrefix: GRUTA
  product:
    name: "GRUTA Campo"
    version: "1.0"
  source:
    repo: ../..
    commit: "3117940"
    branch: main
  client:
    organization: "GRUTA S.A.C."
    representative:
      name: "<...>"
      role: "Gerente general"
  approver:
    name: "Ana Pérez"
    role: "Gerente de Operaciones"
  provider:
    name: "Equipo de desarrollo"
    members: ["Dev A", "Dev B"]
  contacts:
    - role: "Soporte técnico"
      name: "<...>"
      phone: "<...>"
      email: "<...>"
  environments:
    - name: Producción
      url: https://app.example.com
  dates:
    delivery: 2026-12-18
    signature: "<...>"
  technicalDeliverables:
    - name: "Código fuente"
      detail: "Rama main, commit 3117940"

# Lista de documentos (comentario que debe conservarse)
documents:
  - { type: manual-usuario, version: "1.1", status: final, audience: "Operadores" }
`;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('manifest & catalog', () => {
  it('validates a full manifest including <...> placeholders and computes codes for all 11 catalog types', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(manifestPath, VALID_MANIFEST_YAML, 'utf8');

    const manifest = loadManifest(manifestPath);
    expect(manifest.locale).toBe('es');
    expect(manifest.delivery.codePrefix).toBe('GRUTA');
    expect(manifest.delivery.dates.delivery).toBe('2026-12-18');
    expect(manifest.delivery.client.representative?.name).toBe('<...>');
    expect(manifest.documents).toHaveLength(1);

    const expectedSiglas: Record<string, string> = {
      'manual-usuario': 'MU',
      'manual-despliegue': 'MD',
      'informe-verificacion': 'IVF',
      'acta-entrega': 'AE',
      'pruebas-aceptacion': 'PA',
      'notas-version': 'NV',
      'manual-tecnico': 'MT',
      'diccionario-datos': 'DD',
      'dependencias-licencias': 'IL',
      'guias-rapidas': 'GR',
      'guia-visual': 'GV',
    };
    expect(DOCUMENT_TYPES).toHaveLength(11);
    for (const type of DOCUMENT_TYPES) {
      expect(DOCUMENT_CATALOG[type].sigla).toBe(expectedSiglas[type]);
      expect(documentCode('GRUTA', type)).toBe(`GRUTA-${expectedSiglas[type]}-001`);
    }

    const pkg = loadPackage(dir);
    expect(pkg.mode).toBe('manifest');
    expect(pkg.documents[0].code).toBe('GRUTA-MU-001');
    expect(pkg.documents[0].audience).toBe('Operadores');
  });

  it('rejects unknown document types, duplicate types, invalid status, and hardcoded credentials', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('type: manual-usuario', 'type: manual-inventado'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(ConfigError);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML + '  - { type: manual-usuario, version: "2.0", status: draft }\n',
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/Tipo de documento duplicado/);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('status: final', 'status: approved'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(ConfigError);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('passwordEnv: HANDOVER_ADMIN_PASSWORD', 'password: "secret"'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/No almacene credenciales en la configuración/);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('locale: es', 'locale: en').replace(
        'passwordEnv: HANDOVER_ADMIN_PASSWORD',
        'password: "secret"',
      ),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/Credentials must not be stored in config/);
  });

  it('rejects unquoted numeric and scientific-notation delivery.source.commit values in both es and en', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('commit: "3117940"', 'commit: 3117940'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/cadena entre comillas/i);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('commit: "3117940"', 'commit: 1e10234'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/cadena entre comillas/i);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML
        .replace('locale: es', 'locale: en')
        .replace('commit: "3117940"', 'commit: 3117940'),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/quoted string/i);
  });

  it('says delivery.source.commit is required when it is missing, and does not share default objects', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');

    fs.writeFileSync(manifestPath, VALID_MANIFEST_YAML.replace('    commit: "3117940"\n', ''), 'utf8');
    expect(() => loadManifest(manifestPath)).toThrowError(/delivery\.source\.commit es obligatorio/);

    fs.writeFileSync(manifestPath, VALID_MANIFEST_YAML.replace(/^app:\n(?: {2}.*\n)+/m, ''), 'utf8');
    const first = loadManifest(manifestPath);
    first.app.roles.push({ id: 'x', name: 'x' });
    expect(loadManifest(manifestPath).app.roles).toEqual([]);
  });

  it('explains expected "Nombre (Rol)" / "Name (Role)" format when delivery.provider.members receives objects', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace(
        'members: ["Dev A", "Dev B"]',
        'members:\n      - name: "Dev A"\n        role: "Lead"',
      ),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/Nombre \(Rol\)/);

    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML.replace('locale: es', 'locale: en').replace(
        'members: ["Dev A", "Dev B"]',
        'members:\n      - name: "Dev A"\n        role: "Lead"',
      ),
      'utf8',
    );
    expect(() => loadManifest(manifestPath)).toThrowError(/Name \(Role\)/);
  });

  it('preserves inline comments, alignment, and following sections when addDocumentToManifest adds a document', () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');
    const content = [
      '# Top comment',
      'locale: es                    # es | en',
      'brand:',
      '  primaryColor: "#1F4E79"     # color principal',
      '  # logo: assets/logo.png     # opcional',
      'documents:                    # orden del acta',
      '  - { type: manual-usuario, version: "1.0", status: draft } # comentario del doc',
      '  # comentario final dentro de documents',
      'schema:                       # config de esquema',
      '  engine: postgres',
      '',
    ].join('\n');
    fs.writeFileSync(manifestPath, content, 'utf8');

    expect(addDocumentToManifest(manifestPath, { type: 'acta-entrega', version: '1.0', status: 'draft' })).toBe(true);
    const updated = fs.readFileSync(manifestPath, 'utf8');

    expect(updated).toContain('locale: es                    # es | en');
    expect(updated).toContain('  primaryColor: "#1F4E79"     # color principal');
    expect(updated).toContain('  # logo: assets/logo.png     # opcional');
    expect(updated).toContain('documents:                    # orden del acta');
    expect(updated).toContain('  - { type: manual-usuario, version: "1.0", status: draft } # comentario del doc');
    expect(updated).toContain('  - { type: acta-entrega, version: "1.0", status: draft }');
    expect(updated).toContain('  # comentario final dentro de documents');
    expect(updated).toContain('schema:                       # config de esquema');
    expect(updated.indexOf('acta-entrega')).toBeLessThan(updated.indexOf('schema:'));
  });
});

describe('legacy compatibility & migrate', () => {
  it('builds a legacy fixture with a deprecation notice and migrate yields identical .docx counts', async () => {
    const fixtureSrc = path.resolve('tests/fixtures/basic');
    const legacyDir = makeTempDir('handover-legacy-');
    copyDirRecursive(fixtureSrc, legacyDir);

    const legacyIo = createCaptureIo();
    const legacyCode = await runCli(['build', '--dir', legacyDir, '--no-pdf'], { io: legacyIo.io });
    expect(legacyCode).toBe(0);
    expect(legacyIo.warns.some((w) => w.includes('handover migrate'))).toBe(true);
    const legacySummary = legacyIo.logs.find((l) => l.includes('capítulos'));
    expect(legacySummary).toBeDefined();

    // Migrate a separate temp copy
    const migratedDir = makeTempDir('handover-migrated-');
    copyDirRecursive(fixtureSrc, migratedDir);

    const migrateIo = createCaptureIo();
    const migrateCode = await runCli(['migrate', '--dir', migratedDir], { io: migrateIo.io });
    expect(migrateCode).toBe(0);
    expect(fs.existsSync(path.join(migratedDir, 'handover.yaml'))).toBe(true);
    expect(fs.readFileSync(path.join(migratedDir, 'handover.yaml'), 'utf8')).toMatch(/commit:\s+"<commit>"/);
    expect(fs.existsSync(path.join(migratedDir, 'handover.config.yaml'))).toBe(false);
    expect(fs.existsSync(path.join(migratedDir, 'documents', 'manual-usuario', 'manual.md'))).toBe(true);
    expect(fs.existsSync(path.join(migratedDir, 'manual-usuario'))).toBe(false);
    expect(migrateIo.logs.some((l) => l.includes('Movido:'))).toBe(true);

    // Build migrated copy
    const buildIo = createCaptureIo();
    const buildCode = await runCli(['build', '--all', '--no-pdf', '--dir', migratedDir], {
      io: buildIo.io,
    });
    expect(buildCode).toBe(0);
    const migratedSummary = buildIo.logs.find((l) => l.includes('capítulos'));
    expect(migratedSummary).toBeDefined();

    // Compare counts portion inside parentheses
    const extractCounts = (line: string) => /\((.+)\)$/.exec(line)?.[1];
    expect(extractCounts(migratedSummary!)).toBe(extractCounts(legacySummary!));

    // Refuses to migrate if target already exists
    fs.writeFileSync(path.join(migratedDir, 'handover.config.yaml'), 'organization: "X"\n', 'utf8');
    const refuseIo = createCaptureIo();
    const refuseCode = await runCli(['migrate', '--dir', migratedDir], { io: refuseIo.io });
    expect(refuseCode).toBe(1);
    expect(refuseIo.errors.some((e) => e.includes('ya existe'))).toBe(true);
  });

  it('F7: rewrites brand.logo inside manual-usuario/ and rolls back when migrate fails', async () => {
    const dir = makeTempDir('handover-migrate-logo-');
    const legacyManual = path.join(dir, 'manual-usuario');
    fs.mkdirSync(path.join(legacyManual, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(legacyManual, 'manual.md'), '# Manual\n\n## 1. Inicio\n\nOk.\n', 'utf8');
    fs.writeFileSync(path.join(legacyManual, 'assets', 'logo.png'), 'png', 'utf8');
    fs.writeFileSync(
      path.join(dir, 'handover.config.yaml'),
      `organization: "Acme"
brand:
  logo: "manual-usuario/assets/logo.png"
`,
      'utf8',
    );

    // Simulate failure writing handover.yaml -> manual-usuario/ must be rolled back and config kept
    const origWrite = fs.writeFileSync;
    const writeSpy = vi.spyOn(fs, 'writeFileSync').mockImplementation((filePath, data, opts) => {
      if (String(filePath).endsWith('handover.yaml')) {
        throw new Error('disk full');
      }
      return origWrite(filePath, data, opts);
    });
    const failIo = createCaptureIo();
    const failCode = await runCli(['migrate', '--dir', dir], { io: failIo.io });
    writeSpy.mockRestore();

    expect(failCode).toBe(1);
    expect(fs.existsSync(path.join(dir, 'handover.config.yaml'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'handover.yaml'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'manual-usuario', 'manual.md'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'documents', 'manual-usuario'))).toBe(false);

    // Successful migrate rewrites brand.logo inside manual-usuario/
    const okIo = createCaptureIo();
    expect(await runCli(['migrate', '--dir', dir], { io: okIo.io })).toBe(0);
    const manifest = fs.readFileSync(path.join(dir, 'handover.yaml'), 'utf8');
    expect(manifest).toContain('logo: documents/manual-usuario/assets/logo.png');
    expect(fs.existsSync(path.join(dir, 'documents', 'manual-usuario', 'assets', 'logo.png'))).toBe(true);
  });

  it('preserves brand.referenceDoc in buildManifestYamlFromLegacy', () => {
    const yaml = buildManifestYamlFromLegacy({
      locale: 'es',
      organization: 'Acme',
      author: 'Equipo',
      brand: {
        primaryColor: '#1F3A5F',
        logo: 'assets/logo.png',
        referenceDoc: 'assets/plantilla-cliente.docx',
        font: 'Calibri',
      },
      app: {
        viewport: { width: 1366, height: 800 },
        roles: [],
      },
    });
    expect(yaml).toContain('referenceDoc: assets/plantilla-cliente.docx');
    expect(yaml).toContain('logo: assets/logo.png');
  });
});

describe('multi-file documents & source map', () => {
  it('reports original filename and line number for errors in the second .md file', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), VALID_MANIFEST_YAML, 'utf8');
    const docDir = path.join(dir, 'documents', 'manual-usuario');
    fs.mkdirSync(docDir, { recursive: true });

    fs.writeFileSync(
      path.join(docDir, '01-intro.md'),
      '# Manual\n# GRUTA\n\n## 1. Introducción\n\nTexto inicial.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(docDir, '02-tabla.md'),
      '## 2. Datos\n\nLínea normal.\n\n| A | B |\n|---|---|\n| 1 | 2 |\n',
      'utf8',
    );

    const lintIo = createCaptureIo();
    const code = await runCli(['lint', '--dir', dir], { io: lintIo.io });
    expect(code).toBe(1);
    expect(
      lintIo.errors.some((e) => e.includes('documents/manual-usuario/02-tabla.md:5') && e.includes('table-missing-caption')),
    ).toBe(true);
  });

  it('selects numbered .md files over manual.md/notes, falls back to index.md or manual.md, and explains the rule when none match', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), VALID_MANIFEST_YAML, 'utf8');
    const docDir = path.join(dir, 'documents', 'manual-usuario');
    fs.mkdirSync(docDir, { recursive: true });

    // Only notes -> error explaining the rule
    fs.writeFileSync(path.join(docDir, 'PLAN.md'), '# Notes\n', 'utf8');
    fs.writeFileSync(path.join(docDir, 'notas.md'), '# Extra notes\n', 'utf8');
    const noneIo = createCaptureIo();
    expect(await runCli(['lint', '--dir', dir], { io: noneIo.io })).toBe(1);
    expect(
      noneIo.errors.some((e) => e.includes('00-portada.md') && e.includes('index.md') && e.includes('manual.md')),
    ).toBe(true);

    // index.md fallback ignores PLAN.md and notas.md
    fs.writeFileSync(path.join(docDir, 'index.md'), '# Index doc\n\n## 1. Inicio\n\nContenido.\n', 'utf8');
    const idxSource = loadDocumentSource(docDir, 'documents/manual-usuario')!;
    expect(idxSource.files).toEqual(['documents/manual-usuario/index.md']);

    // Numbered files take precedence over index.md, manual.md, and notes
    fs.writeFileSync(path.join(docDir, 'manual.md'), '# Manual\n', 'utf8');
    fs.writeFileSync(path.join(docDir, '01_primero.md'), '# First\n\n## 1. Uno\n', 'utf8');
    fs.writeFileSync(path.join(docDir, '02-segundo.md'), '## 2. Dos\n', 'utf8');
    const numSource = loadDocumentSource(docDir, 'documents/manual-usuario')!;
    expect(numSource.files).toEqual([
      'documents/manual-usuario/01_primero.md',
      'documents/manual-usuario/02-segundo.md',
    ]);
  });

  it('reports original file:line for duplicate heading numbers across multiple files', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), VALID_MANIFEST_YAML, 'utf8');
    const docDir = path.join(dir, 'documents', 'manual-usuario');
    fs.mkdirSync(docDir, { recursive: true });

    fs.writeFileSync(
      path.join(docDir, '01-uno.md'),
      '# Manual\n\n## 1. Introducción\n\nTexto.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(docDir, '02-dos.md'),
      '## 1. Repetido\n\nTexto.\n',
      'utf8',
    );

    const lintIo = createCaptureIo();
    await runCli(['lint', '--dir', dir], { io: lintIo.io });
    expect(
      lintIo.warns.some(
        (w) =>
          w.includes('documents/manual-usuario/02-dos.md:1') &&
          w.includes('documents/manual-usuario/01-uno.md:3'),
      ),
    ).toBe(true);
  });
});

describe('variables resolution', () => {
  it('resolves delivery/doc/docs vars, escapes \\{{, skips code spans/blocks, and errors on unknown paths with file:line', () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      VALID_MANIFEST_YAML + '  - { type: acta-entrega, version: "2.3", status: draft }\n',
      'utf8',
    );
    const pkg = loadPackage(dir);
    const doc = pkg.documents[0];
    const docDir = doc.dir;
    fs.mkdirSync(docDir, { recursive: true });

    fs.writeFileSync(
      path.join(docDir, '01-a.md'),
      [
        'Producto: {{product.name}} v{{product.version}} ({{source.commit}})',
        'Doc: {{doc.code}} v{{doc.version}} — {{doc.title}}',
        'Otro: {{docs.acta-entrega.code}} v{{docs.acta-entrega.version}}',
        'Escape: \\{{product.name}}',
        'Inline code: `{{no.reemplazar}}` y `\\{{literal}}`',
        '```yaml',
        '{{no.reemplazar.bloque}}',
        '```',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(docDir, '02-b.md'),
      'Linea 1\nError: {{no.existe.aqui}}\n',
      'utf8',
    );

    const source = loadDocumentSource(docDir, doc.relDir)!;
    const context = buildVariableContext(pkg, doc);
    const { markdown, errors } = resolveVariables(source, context, 'es');

    expect(markdown).toContain('Producto: GRUTA Campo v1.0 (3117940)');
    expect(markdown).toContain('Doc: GRUTA-MU-001 v1.1 — Manual de usuario');
    expect(markdown).toContain('Otro: GRUTA-AE-001 v2.3');
    expect(markdown).toContain('Escape: {{product.name}}');
    expect(markdown).toContain('Inline code: `{{no.reemplazar}}` y `\\{{literal}}`');
    expect(markdown).toContain('{{no.reemplazar.bloque}}');

    expect(errors).toHaveLength(1);
    expect(errors[0].file).toBe('documents/manual-usuario/02-b.md');
    expect(errors[0].line).toBe(2);
    expect(errors[0].path).toBe('no.existe.aqui');
  });

  it('F6: skips HTML comments in resolveVariables and rejects multiline inline values to preserve sourceMap', () => {
    const dir = makeTempDir();
    const multilineManifest = VALID_MANIFEST_YAML.replace(
      'name: "GRUTA Campo"',
      'name: "GRUTA\\nCampo"',
    );
    fs.writeFileSync(path.join(dir, 'handover.yaml'), multilineManifest, 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[0];
    fs.mkdirSync(doc.dir, { recursive: true });

    fs.writeFileSync(
      path.join(doc.dir, '01-comments.md'),
      [
        '<!-- {{no.existe.comentario}} -->',
        '<!--',
        '{{tampoco.existe}}',
        '-->',
        'Inline <!-- {{ignorado}} --> y {{doc.version}}',
        'Multilínea: {{product.name}}',
        'Después: {{no.existe.linea7}}',
      ].join('\n'),
      'utf8',
    );

    const source = loadDocumentSource(doc.dir, doc.relDir)!;
    const context = buildVariableContext(pkg, doc);
    const { markdown, errors } = resolveVariables(source, context, 'es');

    expect(markdown).toContain('<!-- {{no.existe.comentario}} -->');
    expect(markdown).toContain('Inline <!-- {{ignorado}} --> y 1.1');
    expect(markdown).toContain('Multilínea: {{product.name}}');
    expect(markdown.split('\n')).toHaveLength(7);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({
      file: 'documents/manual-usuario/01-comments.md',
      line: 6,
      path: 'product.name',
    });
    expect(errors[1]).toMatchObject({
      file: 'documents/manual-usuario/01-comments.md',
      line: 7,
      path: 'no.existe.linea7',
    });
  });
});

describe('generated cover', () => {
  it('generates cover metadata from manifest when markdown has no **Key:** lines', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), VALID_MANIFEST_YAML, 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[0];

    const parsed = parseManual('# Manual de Usuario\n# GRUTA Campo\n\n[[TOC]]\n\n## 1. Inicio\n\nHola.\n');
    expect(parsed.cover.metadata).toHaveLength(0);

    applyGeneratedCover(parsed, pkg, doc);
    const byKey = new Map(parsed.cover.metadata.map((m) => [m.key, m.value]));
    expect(byKey.get('Código del documento')).toBe('GRUTA-MU-001');
    expect(byKey.get('Versión del documento')).toBe('1.1');
    expect(byKey.get('Fecha')).toBe('2026-12-18');
    expect(byKey.get('Dirigido a')).toBe('Operadores');
    expect(byKey.get('Elaborado por')).toBe('Equipo de desarrollo');
    expect(byKey.get('Revisado y aprobado por')).toBe('Ana Pérez (Gerente de Operaciones)');
    expect(byKey.get('Estado')).toBe('Final');
    expect(byKey.get('Commit entregado')).toBe('3117940');
  });

  it('keeps custom cover lines when the document writes them', () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), VALID_MANIFEST_YAML, 'utf8');
    const pkg = loadPackage(dir);
    const doc = pkg.documents[0];

    const parsed = parseManual('# Manual\n\n**Código propio:** GRUTA-CUSTOM\n\n## 1. Inicio\n');
    applyGeneratedCover(parsed, pkg, doc);
    expect(parsed.cover.metadata).toHaveLength(1);
    expect(parsed.cover.metadata[0].key).toBe('Código propio');
    expect(parsed.cover.metadata[0].value).toBe('GRUTA-CUSTOM');
  });

  it('defaults Dirigido a to client.organization when document has no audience', () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      VALID_MANIFEST_YAML.replace(', audience: "Operadores"', ''),
      'utf8',
    );
    const pkg = loadPackage(dir);
    const doc = pkg.documents[0];

    const parsed = parseManual('# Manual de Usuario\n# GRUTA Campo\n\n[[TOC]]\n\n## 1. Inicio\n');
    applyGeneratedCover(parsed, pkg, doc);
    const byKey = new Map(parsed.cover.metadata.map((m) => [m.key, m.value]));
    expect(byKey.get('Dirigido a')).toBe('GRUTA S.A.C.');
  });
});

describe('new, build --all, status, and cross-document vars', () => {
  it('new adds document preserving comments, never overwrites, and rejects invalid type', async () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(manifestPath, VALID_MANIFEST_YAML, 'utf8');

    const badIo = createCaptureIo();
    expect(await runCli(['new', 'no-existe', '--dir', dir], { io: badIo.io })).toBe(1);

    const newIo = createCaptureIo();
    expect(await runCli(['new', 'acta-entrega', '--dir', dir], { io: newIo.io })).toBe(0);

    const mdPath = path.join(dir, 'documents', 'acta-entrega', 'manual.md');
    expect(fs.existsSync(mdPath)).toBe(true);
    const updatedManifest = fs.readFileSync(manifestPath, 'utf8');
    expect(updatedManifest).toContain('# Comentario superior importante');
    expect(updatedManifest).toContain('# Lista de documentos (comentario que debe conservarse)');
    expect(updatedManifest).toContain('acta-entrega');

    // Never overwrites existing file or duplicates manifest entry
    fs.writeFileSync(mdPath, '# Custom acta\n\n## 1. Propio\n', 'utf8');
    const secondIo = createCaptureIo();
    expect(await runCli(['new', 'acta-entrega', '--dir', dir], { io: secondIo.io })).toBe(0);
    expect(fs.readFileSync(mdPath, 'utf8')).toBe('# Custom acta\n\n## 1. Propio\n');
    const pkg = loadPackage(dir);
    expect(pkg.documents.filter((d) => d.type === 'acta-entrega')).toHaveLength(1);
  });

  it('propagates {{docs.manual-usuario.version}} when handover.yaml changes, enforces --all when multiple docs exist, and reports status', async () => {
    const dir = makeTempDir();
    const manifestPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(
      manifestPath,
      VALID_MANIFEST_YAML + '  - { type: acta-entrega, version: "1.0", status: draft }\n',
      'utf8',
    );

    const muDir = path.join(dir, 'documents', 'manual-usuario');
    const aeDir = path.join(dir, 'documents', 'acta-entrega');
    fs.mkdirSync(muDir, { recursive: true });
    fs.mkdirSync(aeDir, { recursive: true });

    fs.writeFileSync(
      path.join(muDir, 'manual.md'),
      '# Manual de Usuario\n# GRUTA Campo\n\n## 1. Introducción\n\nIntro.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(aeDir, 'manual.md'),
      '# Acta de Entrega\n# GRUTA Campo\n\n[[TOC]]\n\n## 1. Documentos entregados\n\nManual de usuario versión {{docs.manual-usuario.version}} (código {{docs.manual-usuario.code}}).\n',
      'utf8',
    );

    // Without type or --all -> error when multiple docs exist
    const ambigIo = createCaptureIo();
    expect(await runCli(['build', '--dir', dir, '--no-pdf'], { io: ambigIo.io })).toBe(1);
    expect(ambigIo.errors.some((e) => e.includes('--all'))).toBe(true);

    // build --all succeeds
    const build1Io = createCaptureIo();
    expect(await runCli(['build', '--all', '--no-pdf', '--dir', dir], { io: build1Io.io })).toBe(0);
    const aeDocx = path.join(aeDir, 'dist', 'GRUTA-AE-001 Acta de entrega y conformidad v1.0.docx');
    const xml1 = await readDocxXml(aeDocx);
    expect(xml1).toContain('versión 1.1');
    expect(xml1).toContain('GRUTA-MU-001');
    // Generated cover on acta-entrega
    expect(xml1).toContain('GRUTA-AE-001');
    expect(xml1).toContain('Ana Pérez (Gerente de Operaciones)');
    expect(xml1).toContain('3117940');

    // Change manual-usuario version in handover.yaml and rebuild only acta-entrega
    const v2Manifest = fs.readFileSync(manifestPath, 'utf8').replace('version: "1.1"', 'version: "2.4"');
    fs.writeFileSync(manifestPath, v2Manifest, 'utf8');

    const build2Io = createCaptureIo();
    expect(await runCli(['build', 'acta-entrega', '--no-pdf', '--dir', dir], { io: build2Io.io })).toBe(0);
    const xml2 = await readDocxXml(aeDocx);
    expect(xml2).toContain('versión 2.4');
    expect(xml2).not.toContain('versión 1.1');

    // status shows both documents with code, version, status, and current-version build status
    const statusIo = createCaptureIo();
    expect(await runCli(['status', '--dir', dir], { io: statusIo.io })).toBe(0);
    const out = statusIo.logs.join('\n');
    expect(out).toContain('manual-usuario [GRUTA-MU-001] v2.4');
    expect(out).toContain('GRUTA-MU-001 Manual de usuario v2.4.docx): sin compilar');
    expect(out).toContain('acta-entrega [GRUTA-AE-001] v1.0');
    expect(out).toMatch(/GRUTA-AE-001 Acta de entrega y conformidad v1\.0\.docx\): \d{4}-\d{2}-\d{2}T/);

    // recapture <type> passes documents/<type> directory
    const mockRecapture = vi.fn(async () => ({ captured: ['shot1'], failed: [] }));
    const recIo = createCaptureIo();
    expect(
      await runCli(['recapture', 'acta-entrega', '--dir', dir], { io: recIo.io, recapture: mockRecapture }),
    ).toBe(0);
    expect(mockRecapture).toHaveBeenCalledWith(
      expect.objectContaining({ manualDir: aeDir }),
    );
  });
});
