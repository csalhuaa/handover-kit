import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config.js';

const tmpDirs: string[] = [];

function writeTempConfig(yamlText: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-cfg-'));
  tmpDirs.push(dir);
  const filePath = path.join(dir, 'handover.config.yaml');
  fs.writeFileSync(filePath, yamlText, 'utf8');
  return filePath;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('loadConfig', () => {
  it('loads a minimal config and applies defaults', () => {
    const file = writeTempConfig('organization: "Acme Corp"\n');
    const cfg = loadConfig(file);

    expect(cfg.locale).toBe('es');
    expect(cfg.organization).toBe('Acme Corp');
    expect(cfg.author).toBe('');
    expect(cfg.brand.primaryColor).toBe('#1F3A5F');
    expect(cfg.brand.font).toBe('Calibri');
    expect(cfg.brand.logo).toBeUndefined();
    expect(cfg.app.viewport).toEqual({ width: 1366, height: 800 });
    expect(cfg.app.roles).toEqual([]);
  });

  it('loads the basic fixture config', () => {
    const fixtureConfig = path.resolve('tests/fixtures/basic/handover.config.yaml');
    const cfg = loadConfig(fixtureConfig);

    expect(cfg.locale).toBe('es');
    expect(cfg.organization).toBe('Organización de Prueba');
    expect(cfg.brand.primaryColor).toBe('#2B547E');
    expect(cfg.brand.logo).toBe('assets/logo.png');
    expect(cfg.app.roles).toHaveLength(1);
    expect(cfg.app.roles[0].id).toBe('admin');
  });

  it('throws ConfigError with file path when file is missing', () => {
    const missing = path.resolve('tests/fixtures/does-not-exist.yaml');
    expect(() => loadConfig(missing)).toThrowError(ConfigError);
    expect(() => loadConfig(missing)).toThrowError(missing);
  });

  it('throws ConfigError with file path on invalid hex color', () => {
    const file = writeTempConfig(
      'organization: "Acme"\nbrand:\n  primaryColor: "not-a-color"\n',
    );
    expect(() => loadConfig(file)).toThrowError(ConfigError);
    expect(() => loadConfig(file)).toThrowError(file);
    expect(() => loadConfig(file)).toThrowError(/primaryColor/);
  });

  it('throws ConfigError when organization is missing', () => {
    const file = writeTempConfig('locale: en\n');
    expect(() => loadConfig(file)).toThrowError(ConfigError);
    expect(() => loadConfig(file)).toThrowError(/organization/);
  });

  it('rejects hardcoded credentials in roles with localized es/en messages', () => {
    const esFile = writeTempConfig(`
organization: "Acme"
app:
  roles:
    - id: admin
      name: Admin
      userEnv: ADMIN_USER
      passwordEnv: ADMIN_PASS
      password: "secret"
`);
    expect(() => loadConfig(esFile)).toThrowError(ConfigError);
    expect(() => loadConfig(esFile)).toThrowError(/No almacene credenciales en la configuración/);

    const enFile = writeTempConfig(`
locale: en
organization: "Acme"
app:
  roles:
    - id: admin
      name: Admin
      userEnv: ADMIN_USER
      passwordEnv: ADMIN_PASS
      password: "secret"
`);
    expect(() => loadConfig(enFile)).toThrowError(ConfigError);
    expect(() => loadConfig(enFile)).toThrowError(/Credentials must not be stored in config/);
  });

  it('allows roles without userEnv and passwordEnv for apps without login', () => {
    const file = writeTempConfig(`
organization: "Acme"
app:
  baseUrl: http://localhost:3000
  roles:
    - id: visitor
      name: Visitante
`);
    const cfg = loadConfig(file);
    expect(cfg.app.roles).toHaveLength(1);
    expect(cfg.app.roles[0].id).toBe('visitor');
    expect(cfg.app.roles[0].userEnv).toBeUndefined();
    expect(cfg.app.roles[0].passwordEnv).toBeUndefined();
  });
});
