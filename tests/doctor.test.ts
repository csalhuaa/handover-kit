import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import type { DoctorProbes } from '../src/doctor.js';

const tempDirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-doctor-'));
  tempDirs.push(d);
  return d;
}
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

function capture(): { io: CliIo; logs: string[] } {
  const logs: string[] = [];
  return { io: { log: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => logs.push(m) }, logs };
}

const allPresent: DoctorProbes = {
  nodeVersion: () => '22.3.0',
  detectWord: async () => true,
  findSoffice: async () => null,
  chromiumInstalled: async () => true,
  dockerVersion: async () => '27.0.1',
  gitInfo: () => ({ commit: 'abcdef1234567890', dirty: false }),
};

describe('handover doctor', () => {
  it('reports ok for everything present and exits 0', async () => {
    const { io, logs } = capture();
    const code = await runCli(['doctor', '--dir', tmp()], { io, doctorProbes: allPresent });
    const out = logs.join('\n');
    expect(code).toBe(0);
    expect(out).toContain('[ok] Node.js 22.3.0');
    expect(out).toContain('Microsoft Word');
    expect(out).toContain('[ok] Navegador para capturas listo');
    expect(out).toContain('[ok] Docker disponible (27.0.1)');
    expect(out).toContain('commit abcdef123456, árbol limpio');
    expect(out).not.toContain('[falta]');
  });

  it('warns with fix hints when optional tools are missing, still exit 0', async () => {
    const { io, logs } = capture();
    const probes: DoctorProbes = {
      ...allPresent,
      detectWord: async () => false,
      chromiumInstalled: async () => false,
      dockerVersion: async () => null,
      gitInfo: () => null,
    };
    const code = await runCli(['doctor', '--dir', tmp()], { io, doctorProbes: probes });
    const out = logs.join('\n');
    expect(code).toBe(0);
    expect(out).toContain('[aviso] PDF no disponible; "handover build --no-pdf" funciona');
    expect(out).toContain('npx playwright install chromium');
    expect(out).toContain('[aviso] Docker no disponible');
    expect(out).toContain('git init');
  });

  it('always prints the draw.io line and scopes Docker to schema/pdf engine docker', async () => {
    const present = capture();
    await runCli(['doctor', '--dir', tmp()], {
      io: present.io,
      doctorProbes: { ...allPresent, findDrawio: () => 'C:/draw.io/draw.io.exe', dockerVersion: async () => null },
    });
    const out = present.logs.join('\n');
    expect(out).toContain('[ok] draw.io desktop disponible (C:/draw.io/draw.io.exe)');
    expect(out).toContain('schema.engine: docker o pdf.engine: docker');
    expect(out).not.toContain('extraer');

    const absent = capture();
    await runCli(['doctor', '--dir', tmp()], { io: absent.io, doctorProbes: allPresent });
    expect(absent.logs.join('\n')).toContain('[aviso] draw.io desktop no instalado');
  });

  it('reports optional adb check with path, source, and connected devices', async () => {
    const present = capture();
    const code = await runCli(['doctor', '--dir', tmp()], {
      io: present.io,
      doctorProbes: {
        ...allPresent,
        findAdb: async () => ({
          path: 'D:/Android/Sdk/platform-tools/adb.exe',
          source: 'ANDROID_HOME',
          devices: ['emulator-5554'],
        }),
      },
    });
    expect(code).toBe(0);
    expect(present.logs.join('\n')).toContain(
      '[ok] adb disponible (D:/Android/Sdk/platform-tools/adb.exe, origen: ANDROID_HOME; 1 dispositivo(s): emulator-5554)',
    );

    const absent = capture();
    const code2 = await runCli(['doctor', '--dir', tmp()], { io: absent.io, doctorProbes: allPresent });
    expect(code2).toBe(0);
    expect(absent.logs.join('\n')).toContain('[aviso] adb no encontrado');
  });

  it('uses LibreOffice when Word is absent and flags a dirty tree', async () => {
    const { io, logs } = capture();
    const probes: DoctorProbes = {
      ...allPresent,
      detectWord: async () => false,
      findSoffice: async () => '/usr/bin/soffice',
      gitInfo: () => ({ commit: 'abcdef1234567890', dirty: true }),
    };
    await runCli(['doctor', '--dir', tmp()], { io, doctorProbes: probes });
    const out = logs.join('\n');
    expect(out).toContain('LibreOffice (/usr/bin/soffice)');
    expect(out).toContain('[aviso] git: commit abcdef123456, con cambios sin confirmar');
  });

  it('fails with exit 1 when Node is older than 22', async () => {
    const { io, logs } = capture();
    const code = await runCli(['doctor', '--dir', tmp()], {
      io,
      doctorProbes: { ...allPresent, nodeVersion: () => '20.11.0' },
    });
    expect(code).toBe(1);
    expect(logs.join('\n')).toContain('[falta] Node.js 20.11.0');
  });

  it('reports the package status and supports --json', async () => {
    const root = tmp();
    const dir = path.join(root, 'docs', 'handover');
    const init = capture();
    await runCli(['init', '--dir', dir], { io: init.io, gitProbe: () => null });
    const { io, logs } = capture();
    const code = await runCli(['doctor', '--dir', dir, '--json'], { io, doctorProbes: allPresent });
    expect(code).toBe(0);
    const parsed = JSON.parse(logs.join('\n')) as { ok: boolean; checks: Array<{ id: string; status: string; message: string }> };
    expect(parsed.ok).toBe(true);
    const pkg = parsed.checks.find((c) => c.id === 'package');
    expect(pkg?.status).toBe('ok');
    expect(pkg?.message).toContain('1 documento(s)');
  });

  it('fails with exit 1 and parse error when handover.yaml is broken', async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'handover.yaml'), 'locale: [unclosed\n', 'utf8');
    const { io, logs } = capture();
    const code = await runCli(['doctor', '--dir', dir], { io, doctorProbes: allPresent });
    const out = logs.join('\n');
    expect(code).toBe(1);
    expect(out).toContain('[falta] handover.yaml no se puede leer:');
    expect(out).toMatch(/YAML|sintaxis|parse/i);
    expect(out).not.toContain('Entorno listo.');
  });
});
