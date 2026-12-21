import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderFactsBlock } from '../src/facts-blocks.js';
import { globToRegExp } from '../src/facts-util.js';
import { buildFacts, type FactsData } from '../src/facts.js';

const tempDirs: string[] = [];
afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
});

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const FILES: Record<string, string> = {
  'infra/docker-compose.yml': [
    'services:',
    '  db:',
    '    image: postgres:16-dev',
    '    environment:',
    '      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-devpass}',
    '  api:',
    '    image: api:dev',
    '    environment:',
    '      DEV_ONLY: "1"',
    '',
  ].join('\n'),
  'infra/prod/docker-compose.a.yml': [
    'services:',
    '  db:',
    '    image: postgres:16',
    '    environment:',
    '      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set the password}',
    '  api:',
    '    image: api:prod',
    '    environment:',
    '      CORS_ORIGINS: ${CORS_ORIGINS:-https://${DOMAIN}}',
    '',
  ].join('\n'),
  'infra/prod/docker-compose.b.yml': ['services:', '  db:', '    image: postgres:16-alt', '    environment:', '      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-altpass}', ''].join('\n'),
};

function makeFacts(config?: Parameters<typeof buildFacts>[0]['config']): FactsData {
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'handover-facts-filter-'));
  tempDirs.push(repoDir);
  for (const [rel, content] of Object.entries(FILES)) {
    fs.mkdirSync(path.dirname(path.join(repoDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(repoDir, rel), content, 'utf8');
  }
  git(repoDir, 'init');
  git(repoDir, 'config', 'user.email', 't@example.com');
  git(repoDir, 'config', 'user.name', 'T');
  git(repoDir, 'add', '.');
  git(repoDir, 'commit', '-m', 'init');
  const pkgDir = path.join(repoDir, 'docs', 'handover');
  fs.mkdirSync(pkgDir, { recursive: true });
  return buildFacts({ packageDir: pkgDir, repoDir, locale: 'es', config });
}

const render = (name: string, args: string, data: FactsData, locale: 'es' | 'en' = 'es') => renderFactsBlock(name, args, data, locale, `[[${name} ${args}]]`)!;
const rowsOf = (r: ReturnType<typeof render>): string[][] => {
  if (!r.ok) throw new Error(r.error);
  return r.table.rows;
};

describe('facts: globs', () => {
  it('matches paths, wildcards and directories', () => {
    expect(globToRegExp('infra/prod/*.yml').test('infra/prod/docker-compose.a.yml')).toBe(true);
    expect(globToRegExp('infra/prod/*.yml').test('infra/docker-compose.yml')).toBe(false);
    expect(globToRegExp('**/docker-compose.yml').test('infra/docker-compose.yml')).toBe(true);
    expect(globToRegExp('infra/prod').test('infra/prod/docker-compose.a.yml')).toBe(true);
    expect(globToRegExp('infra/{prod,dev}/x.yml').test('infra/dev/x.yml')).toBe(true);
  });
});

describe('facts: manifest option facts.compose', () => {
  it('reads every compose file by default', () => {
    expect(makeFacts().source.composeFiles).toHaveLength(3);
  });

  it('limits the compose files read by the extractor', () => {
    const d = makeFacts({ compose: ['infra/prod/docker-compose.a.yml'] });
    expect(d.source.composeFiles).toEqual(['infra/prod/docker-compose.a.yml']);
    expect(d.services.map((s) => `${s.file}:${s.name}`)).toEqual(['infra/prod/docker-compose.a.yml:db', 'infra/prod/docker-compose.a.yml:api']);
    const db = d.services.find((s) => s.name === 'db')!;
    expect(db.uncertain).toBe(false);
    expect(d.env.find((e) => e.name === 'DEV_ONLY')).toBeUndefined();
  });
});

describe('facts: [[SERVICIOS archivo=]]', () => {
  it('without a filter merges every file and flags the duplicated service', () => {
    const d = makeFacts();
    const db = d.services.filter((s) => s.name === 'db' && s.file.startsWith('infra/prod/'));
    expect(db).toHaveLength(2);
    expect(db.every((s) => s.uncertain)).toBe(true);
  });

  it('keeps only the selected file and recomputes the ambiguity on that set', () => {
    const d = makeFacts();
    const rows = rowsOf(render('SERVICIOS', 'archivo=infra/prod/docker-compose.a.yml', d));
    expect(rows.map((r) => r[0])).toEqual(['db', 'api']);
    expect(rows.flat().join('\n')).not.toContain('[por confirmar]');
    expect(rows.find((r) => r[0] === 'db')![1]).toBe('postgres:16');
  });

  it('stays ambiguous when the selected set still has the service twice', () => {
    const d = makeFacts();
    const r = render('SERVICIOS', 'archivo=infra/prod/*.yml', d);
    expect(r.ok && r.table.notices.length).toBeGreaterThan(0);
    expect(rowsOf(r).flat().join('\n')).toContain('[por confirmar]');
  });

  it('accepts the English alias and several globs', () => {
    const d = makeFacts();
    expect(rowsOf(render('SERVICES', 'file=infra/docker-compose.yml,infra/prod/docker-compose.a.yml', d, 'en')).map((r) => r[0])).toHaveLength(4);
  });

  it('reports a filter that matches no file', () => {
    const r = render('SERVICIOS', 'archivo=nada/*.yml', makeFacts());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('infra/prod/docker-compose.a.yml');
  });
});

describe('facts: [[VARIABLES archivo=]] and compose interpolation', () => {
  it('keeps the whole nested interpolation and marks it as derived', () => {
    const cors = makeFacts().env.find((e) => e.name === 'CORS_ORIGINS')!;
    expect(cors.sources.find((s) => s.type === 'compose-reference')!.expr).toBe('${CORS_ORIGINS:-https://${DOMAIN}}');
    expect(cors.uncertain).toBe(true);
    expect(cors.uncertainFields).toContain('default');
    expect(cors.reasons.join(' ')).toContain('${CORS_ORIGINS:-https://${DOMAIN}}');
    expect(makeFacts().env.some((e) => e.name === 'DOMAIN')).toBe(true);
  });

  it('shows the variable as required when the selected files only have the ${X:?} form', () => {
    const d = makeFacts();
    expect(d.env.find((e) => e.name === 'POSTGRES_PASSWORD')!.uncertainFields).toContain('required');
    const r = render('VARIABLES', 'archivo=infra/prod/docker-compose.a.yml', d);
    const row = rowsOf(r).find((x) => x[0] === 'POSTGRES_PASSWORD')!;
    expect(row[2]).toBe('Sí');
    expect(row[3]).not.toContain('[por confirmar]');
    expect(r.ok && r.table.notices.filter((n) => n.includes('POSTGRES_PASSWORD'))).toEqual([]);
  });

  it('stays uncertain when the selected files disagree', () => {
    const d = makeFacts();
    const r = render('VARIABLES', 'archivo=infra/prod/*.yml', d);
    const row = rowsOf(r).find((x) => x[0] === 'POSTGRES_PASSWORD')!;
    expect(row[2]).toBe('[por confirmar]');
    expect(r.ok && r.table.notices.join('\n')).toContain('POSTGRES_PASSWORD');
  });

  it('drops variables declared only outside the selected files', () => {
    const d = makeFacts();
    const names = rowsOf(render('VARIABLES', 'archivo=infra/prod/docker-compose.a.yml', d)).map((r) => r[0]);
    expect(names).toContain('CORS_ORIGINS');
    expect(names).not.toContain('DEV_ONLY');
    expect(rowsOf(render('VARIABLES', 'file=infra/docker-compose.yml', d, 'en')).map((r) => r[0])).toContain('DEV_ONLY');
  });
});
