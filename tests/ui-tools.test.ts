import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DoctorProbes } from '../src/doctor.js';
import { detectKit } from '../src/ui/api/kit.js';
import { toolNeed, type ToolFacts } from '../src/ui/api/tools.js';
import type { SetupResponse, ToolsResponse, ToolStatus } from '../src/ui/contract.js';
import { startUiServer, type UiServerHandle } from '../src/ui/server.js';

const dirs: string[] = [];
const servers: UiServerHandle[] = [];
afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});
function tmp(name = 'handover tools '): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  dirs.push(dir);
  return dir;
}
function write(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const NONE: ToolFacts = {
  pdfEngine: 'auto',
  documents: 0,
  mermaid: 0,
  drawio: 0,
  webShots: 0,
  androidShots: 0,
  androidApp: false,
  schemaDocker: false,
  architectureDocs: [],
};
const need = (id: Parameters<typeof toolNeed>[0], facts: Partial<ToolFacts>) => toolNeed(id, { ...NONE, ...facts }).need;

describe('tool needs of a delivery', () => {
  it('follows pdf.engine for Word, LibreOffice and Docker', () => {
    expect(need('pdf', { documents: 2 })).toBe('required');
    expect(need('pdf', { documents: 2, pdfEngine: 'none' })).toBe('unused');
    expect(need('pdf', { documents: 2, pdfEngine: 'docker' })).toBe('unused');
    expect(need('docker', { pdfEngine: 'docker' })).toBe('required');
    expect(need('docker', { schemaDocker: true })).toBe('required');
    expect(need('docker', {})).toBe('unused');
  });

  it('asks for Chromium, draw.io and adb only when something uses them', () => {
    expect(need('chromium', {})).toBe('unused');
    expect(toolNeed('chromium', { ...NONE, mermaid: 3, webShots: 12 }).reason).toBe('La entrega tiene 3 diagramas Mermaid y 12 capturas.');
    expect(need('drawio', {})).toBe('unused');
    expect(need('drawio', { drawio: 1, architectureDocs: ['el manual técnico'] })).toBe('used');
    expect(need('drawio', { architectureDocs: ['el manual técnico'] })).toBe('recommended');
    expect(need('adb', {})).toBe('unused');
    expect(need('adb', { androidApp: true })).toBe('required');
    expect(need('adb', { androidShots: 2 })).toBe('required');
    expect(need('node', {})).toBe('required');
    expect(need('git', {})).toBe('required');
  });
});

const probes: DoctorProbes = {
  nodeVersion: () => '22.3.0',
  detectWord: async () => true,
  findSoffice: async () => null,
  chromiumInstalled: async () => false,
  dockerVersion: async () => null,
  gitInfo: () => ({ commit: 'abcdef1234567890', dirty: true }),
  findAdb: async () => null,
  findDrawio: () => null,
};

function get<T>(srv: UiServerHandle, pathname: string, cookie = true): Promise<{ status: number; body: T }> {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port: srv.port, path: pathname, headers: cookie ? { Cookie: `handover_ui=${srv.token}` } : {} }, (res) => {
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(text) as T }));
      })
      .on('error', reject);
  });
}

/** A kit folder and a folder on PATH holding a `handover` shim that prints `version`. */
function kitWithShim(version: string | null): { root: string; env: NodeJS.ProcessEnv; bin: string } {
  const root = tmp('handover kit with spaces ');
  write(path.join(root, 'package.json'), JSON.stringify({ version: '2.12.0' }));
  fs.mkdirSync(path.join(root, 'skills'));
  const bin = tmp('handover bin with spaces ');
  if (version) {
    if (process.platform === 'win32') write(path.join(bin, 'handover.cmd'), `@echo off\r\necho ${version} (abc1234)\r\n`);
    else {
      write(path.join(bin, 'handover'), `#!/bin/sh\necho "${version} (abc1234)"\n`);
      fs.chmodSync(path.join(bin, 'handover'), 0o755);
    }
  }
  return { root, bin, env: { ...process.env, PATH: bin, Path: bin } };
}

describe('how the agent runs the kit', () => {
  it('uses `handover` when the same version is on PATH', async () => {
    const { root, env } = kitWithShim('2.12.0');
    const kit = await detectKit({ root, env });
    expect(kit).toMatchObject({ version: '2.12.0', onPath: true, command: 'handover' });
    expect(kit.skillsDir).toBe(`${root.replace(/\\/g, '/')}/skills`);
  });

  it('otherwise runs the kit with node, quoting its path', async () => {
    const quoted = (root: string) => `node "${root.replace(/\\/g, '/')}/dist/cli.js"`;
    for (const version of [null, '2.11.0']) {
      const { root, env } = kitWithShim(version);
      expect(await detectKit({ root, env })).toMatchObject({ onPath: false, command: quoted(root) });
    }
    // A shim inside the delivered repository is never run.
    const { root, env, bin } = kitWithShim('2.12.0');
    expect((await detectKit({ root, env, repoDir: bin })).onPath).toBe(false);
  });
});

/** A package with a technical manual, a Mermaid diagram and a recipe with two shots. */
function createPackage(): { repoDir: string; packageDir: string } {
  const repoDir = tmp();
  const packageDir = path.join(repoDir, 'docs', 'handover');
  write(
    path.join(packageDir, 'handover.yaml'),
    'delivery:\n  codePrefix: DEMO\n  product: { name: Demo, version: "1.0" }\n  client: { organization: Cliente }\n  provider: { name: Proveedor }\n  dates: { delivery: "2026-12-22" }\n  source: { repo: "../..", commit: HEAD }\ndocuments:\n  - { type: manual-tecnico, version: "1.0", status: draft }\n',
  );
  const doc = path.join(packageDir, 'documents', 'manual-tecnico');
  write(path.join(doc, 'manual.md'), '# Manual técnico\n');
  write(path.join(doc, 'diagramas', 'flujo.mmd'), 'flowchart LR\n  a --> b\n');
  return { repoDir, packageDir };
}

describe('GET /api/tools and the kit in GET /api/setup', () => {
  it('reports state and need per tool without leaking the environment', async () => {
    const { repoDir, packageDir } = createPackage();
    const { root, env } = kitWithShim(null);
    env.HANDOVER_SECRET_FOR_TEST = 'no-debe-salir';
    const srv = await startUiServer({ packageDir, repoDir, port: 0, locale: 'es', doctorProbes: probes, kit: { root, env } });
    servers.push(srv);

    expect((await get(srv, '/api/tools', false)).status).toBe(401);
    const res = await get<ToolsResponse>(srv, '/api/tools');
    expect(res.body).not.toHaveProperty('error');
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('no-debe-salir');
    const by = Object.fromEntries(res.body.tools.map((t) => [t.id, t])) as Record<ToolStatus['id'], ToolStatus>;
    expect(by.pdf).toMatchObject({ name: 'Microsoft Word', ready: true, need: 'required' });
    expect(by.chromium).toMatchObject({ ready: false, need: 'required', reason: 'La entrega tiene 1 diagrama Mermaid.' });
    expect(by.chromium.install).toEqual([{ where: 'En la terminal', command: 'npx playwright install chromium' }]);
    expect(by.drawio).toMatchObject({ ready: false, need: 'recommended' });
    expect(by.drawio.reason).toContain('del manual técnico');
    expect(by.adb.need).toBe('unused');
    expect(by.docker).toMatchObject({ ready: false, need: 'unused' });
    // Uncommitted changes do not make git missing.
    expect(by.git).toMatchObject({ ready: true, need: 'required' });
    expect(by.kit).toMatchObject({ ready: false, need: 'recommended' });
    expect(by.kit.install[0].command).toBe('npm i -g github:csalhuaa/handover-kit#dist');
    expect((await get(srv, '/api/tools?refresh=1')).status).toBe(200);

    const setup = await get<SetupResponse>(srv, '/api/setup');
    expect(setup.body.kit).toMatchObject({ onPath: false, command: `node "${root.replace(/\\/g, '/')}/dist/cli.js"` });
  });
});
