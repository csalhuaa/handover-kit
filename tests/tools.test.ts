import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../src/commands.js';
import { locateDrawio } from '../src/diagrams/render.js';
import { runDoctorChecks, type DoctorProbes } from '../src/doctor.js';
import { loadManifest } from '../src/manifest.js';
import { locateSoffice } from '../src/pdf/convert.js';
import { installHint, setConfiguredTools } from '../src/tools.js';

const tempDirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-tools-'));
  tempDirs.push(d);
  return d;
}
afterEach(() => {
  setConfiguredTools(undefined);
  while (tempDirs.length) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

describe('tool location overrides', () => {
  it('env var wins over handover.yaml, which wins over PATH', () => {
    const dir = tmp();
    const envBin = path.join(dir, 'env-drawio');
    const cfgBin = path.join(dir, 'cfg-drawio');
    const pathBin = path.join(dir, 'bin', process.platform === 'win32' ? 'draw.io.exe' : 'drawio');
    fs.mkdirSync(path.dirname(pathBin));
    for (const f of [envBin, cfgBin, pathBin]) fs.writeFileSync(f, '');
    setConfiguredTools({ drawio: 'cfg-drawio' }, dir);

    expect(locateDrawio({ PATH: path.dirname(pathBin), HANDOVER_DRAWIO: envBin }, process.platform)).toEqual({
      bin: envBin,
      source: 'env',
      envVar: 'HANDOVER_DRAWIO',
    });
    expect(locateDrawio({ PATH: path.dirname(pathBin) }, process.platform)).toEqual({ bin: cfgBin, source: 'config' });
    setConfiguredTools(undefined);
    expect(locateDrawio({ PATH: path.dirname(pathBin) }, process.platform)).toEqual({ bin: pathBin, source: 'path' });
  });

  it('reports an override that points to a missing file instead of silently falling back', () => {
    const loc = locateDrawio({ PATH: '', HANDOVER_DRAWIO: '/no/such/drawio' }, 'linux', () => false);
    expect(loc.bin).toBeNull();
    expect(loc.invalid).toMatchObject({ source: 'env', envVar: 'HANDOVER_DRAWIO' });
  });

  it('knows more install locations per OS', () => {
    const win = locateDrawio({ PATH: '', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' }, 'win32', (p) => p.endsWith(path.join('Programs', 'draw.io', 'draw.io.exe')));
    expect(win).toMatchObject({ source: 'known' });
    const mac = locateDrawio({ PATH: '', HOME: '/Users/u' }, 'darwin', (p) => p.startsWith(path.join('/Users/u', 'Applications')));
    expect(mac.bin).toContain(path.join('Applications', 'draw.io.app'));
    const flat = locateDrawio({ PATH: '', HOME: '/home/u' }, 'linux', (p) => p.endsWith('com.jgraph.drawio.desktop'));
    expect(flat.source).toBe('known');
  });

  it('locates LibreOffice through HANDOVER_SOFFICE', async () => {
    const dir = tmp();
    const bin = path.join(dir, 'soffice');
    fs.writeFileSync(bin, '');
    const prev = process.env.HANDOVER_SOFFICE;
    process.env.HANDOVER_SOFFICE = bin;
    try {
      expect(await locateSoffice('linux')).toMatchObject({ bin, source: 'env' });
    } finally {
      if (prev === undefined) delete process.env.HANDOVER_SOFFICE;
      else process.env.HANDOVER_SOFFICE = prev;
    }
  });

  it('reads tools from handover.yaml (relative to the package) when the manifest loads', async () => {
    const root = tmp();
    const dir = path.join(root, 'docs', 'handover');
    await runCli(['init', '--dir', dir], { io: { log: () => undefined, warn: () => undefined, error: () => undefined }, gitProbe: () => null });
    const yamlPath = path.join(dir, 'handover.yaml');
    fs.writeFileSync(path.join(dir, 'my-drawio'), '');
    fs.writeFileSync(yamlPath, `${fs.readFileSync(yamlPath, 'utf8')}\ntools:\n  drawio: my-drawio\n  soffice: ../missing-soffice\n`);
    const manifest = loadManifest(yamlPath);
    expect(manifest.tools).toEqual({ drawio: 'my-drawio', soffice: '../missing-soffice' });
    expect(locateDrawio({ PATH: '' }, process.platform)).toEqual({ bin: path.join(dir, 'my-drawio'), source: 'config' });
    expect((await locateSoffice(process.platform, { PATH: '' })).invalid).toMatchObject({ source: 'config', value: '../missing-soffice' });
  });

  it('gives exact install commands per OS', () => {
    expect(installHint('drawio', 'win32')).toBe('winget install --id JGraph.Draw -e');
    expect(installHint('soffice', 'win32')).toBe('winget install --id TheDocumentFoundation.LibreOffice -e');
    expect(installHint('drawio', 'darwin')).toBe('brew install --cask drawio');
    expect(installHint('soffice', 'darwin')).toBe('brew install --cask libreoffice');
    expect(installHint('drawio', 'linux')).toBe('sudo snap install drawio');
    expect(installHint('soffice', 'linux')).toBe('sudo apt install libreoffice-writer python3-uno');
  });
});

const base: DoctorProbes = {
  nodeVersion: () => '22.3.0',
  detectWord: async () => false,
  findSoffice: async () => null,
  chromiumInstalled: async () => true,
  dockerVersion: async () => '27.0.1',
  gitInfo: () => ({ commit: 'abcdef1234567890', dirty: false }),
};

function capture(): { io: CliIo; logs: string[] } {
  const logs: string[] = [];
  return { io: { log: (m) => logs.push(m), warn: (m) => logs.push(m), error: (m) => logs.push(m) }, logs };
}

describe('doctor tool lines', () => {
  it('shows the path and where it came from', async () => {
    const report = await runDoctorChecks(tmp(), 'en', {
      ...base,
      locateSoffice: async () => ({ bin: '/opt/lo/soffice', source: 'env', envVar: 'HANDOVER_SOFFICE' }),
      locateDrawio: () => ({ bin: '/usr/bin/drawio', source: 'path' }),
    });
    const text = report.checks.map((c) => c.message).join('\n');
    expect(text).toContain('LibreOffice (/opt/lo/soffice; source: environment variable HANDOVER_SOFFICE)');
    expect(text).toContain('draw.io desktop available (/usr/bin/drawio; source: PATH)');
  });

  it('prints the install command for the OS and flags a bad override', async () => {
    const report = await runDoctorChecks(tmp(), 'en', {
      ...base,
      platform: 'win32',
      locateSoffice: async () => ({ bin: null, source: null }),
      locateDrawio: () => ({ bin: null, source: null, invalid: { source: 'env', value: 'C:/nope/draw.io.exe', envVar: 'HANDOVER_DRAWIO' } }),
    });
    const text = report.checks.map((c) => c.message).join('\n');
    expect(text).toContain('winget install --id TheDocumentFoundation.LibreOffice -e');
    expect(text).toContain('winget install --id JGraph.Draw -e');
    expect(text).toContain('HANDOVER_DRAWIO points to "C:/nope/draw.io.exe", which does not exist');
    expect(report.ok).toBe(true);
  });

  it('runs end to end through the CLI in Spanish', async () => {
    const { io, logs } = capture();
    await runCli(['doctor', '--dir', tmp()], {
      io,
      doctorProbes: { ...base, platform: 'darwin', locateDrawio: () => ({ bin: null, source: null }) },
    });
    expect(logs.join('\n')).toContain('brew install --cask drawio');
  });
});
