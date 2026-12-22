import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli } from '../src/commands.js';
import { loadPackage } from '../src/manifest.js';
import { parseManual, type BlockNode } from '../src/manual/parse.js';
import { computeTableColumnWidthsTwips } from '../src/manual/render-docx.js';

const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const MANIFEST = `locale: es
delivery:
  codePrefix: DEMO
  product: { name: "Demo", version: "1.0" }
  source: { repo: ".", commit: "a375c97ff74c457c37f45eb3be12a0b765406972", branch: main }
  client: { organization: "Cliente SA", representative: { name: "Ana", role: "Gerente" } }
  approver: { name: "Luis", role: "Gerente" }
  provider: { name: "Equipo", members: ["Dev"] }
  contacts:
    - { role: "Soporte", name: "Eva", email: "soporte@example.com" }
  dates: { delivery: 2026-12-18 }
documents:
  - { type: acta-entrega, version: "1.0", status: draft }
  - { type: notas-version, version: "1.0", status: draft }
`;

function makePackage(acta: string, notas = '# Notas\n\n## 1. Cambios\n\nTexto.\n'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-engine-'));
  temps.push(dir);
  fs.writeFileSync(path.join(dir, 'handover.yaml'), MANIFEST);
  for (const [type, text] of [['acta-entrega', acta], ['notas-version', notas]]) {
    fs.mkdirSync(path.join(dir, 'documents', type), { recursive: true });
    fs.writeFileSync(path.join(dir, 'documents', type, 'manual.md'), text);
  }
  return dir;
}

async function run(args: string[], convertPdf?: (docx: string, pdf: string) => Promise<never>) {
  const out: string[] = [];
  const push = (m: string) => void out.push(m);
  const code = await runCli(args, { io: { log: push, warn: push, error: push }, ...(convertPdf ? { convertPdf } : {}) });
  return { code, text: out.join('\n') };
}

const output = (dir: string, type = 'acta-entrega') => {
  const dist = path.join(dir, 'documents', type, 'dist');
  return path.join(dist, fs.readdirSync(dist).find((f) => f.endsWith('.docx'))!);
};

async function parts(docx: string) {
  const zip = await JSZip.loadAsync(fs.readFileSync(docx));
  const read = async (re: RegExp) =>
    (await Promise.all(Object.keys(zip.files).filter((f) => re.test(f)).map((f) => zip.file(f)!.async('string')))).join('');
  return { body: await read(/^word\/document\.xml$/), headers: await read(/header\d*\.xml$/), footers: await read(/footer\d*\.xml$/) };
}

const plain = (xml: string) => xml.replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '').replace(/<[^>]+>/g, '');
const table = (md: string) => parseManual(`# D\n\n## 1. Uno\n\nTabla: Partes\n${md}\n`).blocks.find((b): b is Extract<BlockNode, { type: 'table' }> => b.type === 'table')!;

describe('Word engine', () => {
  it('identifies every page and shortens the commit in the prose', async () => {
    const dir = makePackage('# Acta\n\n## 1. Objeto\n\nCommit {{source.commitShort}}.\n');
    expect((await run(['build', 'acta-entrega', '--no-pdf', '--dir', dir])).code).toBe(0);
    const { body, headers, footers } = await parts(output(dir));
    expect(plain(headers)).toContain('Demo');
    expect(plain(footers)).toMatch(/DEMO-AE-001, versión 1\.0/);
    expect(footers).toContain('NUMPAGES');
    expect(plain(body)).toMatch(/Commit a375c97\./);
  });

  it('leaves out the columns without data and draws the options of a list as checkboxes', async () => {
    const dir = makePackage('# Acta\n\n## 1. Contactos\n\n[[CONTACTOS]]\n\n- ☐ Conforme\n- ☐ No conforme\n');
    expect((await run(['build', 'acta-entrega', '--no-pdf', '--dir', dir])).code).toBe(0);
    const { body } = await parts(output(dir));
    expect(plain(body)).toContain('Correo');
    expect(plain(body)).not.toMatch(/Tel[eé]fono/);
    expect(plain(body)).toMatch(/☐Conforme/);
    expect(body).not.toContain('<w:numPr>');
  });

  it('does not let the space after a table spill onto a page of its own', async () => {
    const md = '# D\n\n## 1. Uno\n\nTabla: Datos\n| A | B |\n|---|---|\n| 1 | 2 |\n\n## 2. Dos\n\nTexto.\n';
    const dir = makePackage(md);
    fs.writeFileSync(
      path.join(dir, 'handover.yaml'),
      MANIFEST.replace('version: "1.0", status: draft }\n  - { type: notas', 'version: "1.0", status: draft, chapterPageBreak: true }\n  - { type: notas'),
    );
    expect((await run(['build', 'acta-entrega', '--no-pdf', '--dir', dir])).text).toContain('Generado');
    const { body } = await parts(output(dir));
    expect(body).toMatch(/<\/w:tbl><w:p><w:pPr>(?:(?!<\/w:pPr>)[\s\S])*<w:pageBreakBefore\/>/);
  });

  it('gives the width to the column that makes the table shorter, without splitting words', () => {
    const t = table(
      [
        '| Rol | Descripción | Origen |',
        '|---|---|---|',
        `| Administrador | ${'Explica con detalle qué hace esta parte del sistema. '.repeat(4)}| \`apps/api/src/shared/infrastructure/storage/s3-storage.service.ts\` |`,
        `| Supervisor | ${'Otra descripción larga que necesita espacio. '.repeat(4)}| \`apps/web/src/app/providers/query-client.ts\` |`,
      ].join('\n'),
    );
    const [rol, descripcion, origen] = computeTableColumnWidthsTwips(t.headers, t.rows).map((w) => w / 567);
    expect(rol).toBeGreaterThan(13 * 0.17);
    expect(descripcion).toBeGreaterThan(6);
    expect(rol + descripcion + origen).toBeLessThan(16.1);
  });
});

describe('incremental build', () => {
  it('--all skips what did not change, rebuilds what did, and obeys --force', async () => {
    const dir = makePackage('# Acta\n\n## 1. Uno\n\nTexto.\n');
    const build = (...extra: string[]) => run(['build', '--all', '--no-pdf', '--dir', dir, ...extra]);
    expect((await build()).text).not.toContain('Sin cambios');
    expect((await build()).text.match(/Sin cambios/g)).toHaveLength(2);

    fs.appendFileSync(path.join(dir, 'documents', 'acta-entrega', 'manual.md'), '\nMás texto.\n');
    const third = await build();
    expect(third.text.match(/Sin cambios/g)).toHaveLength(1);
    expect(third.text).toContain('DEMO-AE-001');
    expect((await build('--force')).text).not.toContain('Sin cambios');
    // Naming a document is asking for it.
    expect((await run(['build', 'acta-entrega', '--no-pdf', '--dir', dir])).text).not.toContain('Sin cambios');
  });

  it('does not take an old PDF for the new one when the conversion fails', async () => {
    const dir = makePackage('# Acta\n\n## 1. Uno\n\nTexto.\n');
    await run(['build', 'acta-entrega', '--no-pdf', '--dir', dir]);
    const pdf = output(dir).replace(/\.docx$/, '.pdf');
    fs.writeFileSync(pdf, 'viejo');
    await run(['build', 'acta-entrega', '--dir', dir], async () => {
      throw new Error('Word falló');
    }).catch(() => undefined);
    expect(fs.existsSync(pdf)).toBe(false);
  });
});

describe('processes around the documents', () => {
  it('keeps an answer open while its question is still written in a document', async () => {
    const dir = makePackage('# Acta\n\n## 1. Garantía\n\nDura [por confirmar: ¿Cuánto dura la garantía?].\n');
    fs.writeFileSync(
      path.join(dir, 'review.yaml'),
      `items:
  - id: R-0001
    kind: answer
    status: open
    target: { document: acta-entrega, file: null, line: null, sha256: null }
    prompt: "¿Cuánto dura la garantía?"
    reply: "Seis meses"
    createdAt: "2026-12-22T00:00:00.000Z"
    resolvedAt: null
    resolution: null
`,
    );
    const resolve = () => run(['review', 'resolve', 'R-0001', '--note', 'escrito', '--dir', dir]);
    const refused = await resolve();
    expect(refused.text).toContain('sigue en');
    expect(refused.code).toBe(1);
    fs.writeFileSync(path.join(dir, 'documents', 'acta-entrega', 'manual.md'), '# Acta\n\n## 1. Garantía\n\nDura seis meses.\n');
    const closed = await resolve();
    expect(closed.text).not.toContain('sigue en');
    expect(closed.code).toBe(0);
  });

  it('warns when the certificate leaves an open finding without an agreement', async () => {
    const dir = makePackage('# Acta\n\n## 1. Uno\n\nTabla: Manejo\n| ID | Manejo |\n|---|---|\n| H-001 | Se corrige |\n');
    const finding = (id: string) => `- { id: ${id}, title: T, severity: low, where: Web, found: { date: 2026-12-16 }, status: open }\n`;
    fs.writeFileSync(path.join(dir, 'findings.yaml'), finding('H-001') + finding('H-002'));
    const { text } = await run(['check', '--dir', dir]);
    expect(text).toMatch(/no dice qué se hará con H-002/);
  });

  it('ignores pending markers in comments and finds links to anchors that do not exist', async () => {
    const dir = makePackage('# Acta\n\n## 1. Uno {#uno}\n\n<!-- [por confirmar] -->\n\nVea [esto](#uno) y [aquello](#dos).\n');
    const { text } = await run(['lint', 'acta-entrega', '--dir', dir]);
    expect(text).not.toContain('Marcador que no dice');
    expect(text).toContain('#dos');
    expect(text).not.toContain('"#uno"');
  });

  it('explains the errors of handover.yaml in the language of the package', () => {
    const dir = makePackage('# Acta\n');
    const file = path.join(dir, 'handover.yaml');
    fs.writeFileSync(file, MANIFEST.replace('name: "Eva", ', ''));
    expect(() => loadPackage(dir)).toThrow(/contacts[\s\S]*Falta este dato/);
  });
});
