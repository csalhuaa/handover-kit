import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultPackageDir } from '../src/commands.js';

const tmpDirs: string[] = [];
afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function repoWithPackage(): { root: string; pkg: string } {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'handover-defdir-')));
  tmpDirs.push(root);
  const pkg = path.join(root, 'docs', 'handover');
  fs.mkdirSync(path.join(pkg, 'documents', 'x'), { recursive: true });
  fs.mkdirSync(path.join(root, 'apps', 'web'), { recursive: true });
  fs.writeFileSync(path.join(pkg, 'handover.yaml'), 'schemaVersion: 1\n');
  return { root, pkg };
}

describe('defaultPackageDir', () => {
  it('uses docs/handover from the repository root', () => {
    const { root } = repoWithPackage();
    expect(defaultPackageDir(root)).toBe(path.join('docs', 'handover'));
  });

  it('uses the current folder when it is the package dir (no duplicated path)', () => {
    const { pkg } = repoWithPackage();
    expect(defaultPackageDir(pkg)).toBe('.');
  });

  it('walks up to the nearest handover.yaml from subfolders', () => {
    const { root, pkg } = repoWithPackage();
    expect(defaultPackageDir(path.join(pkg, 'documents', 'x'))).toBe(path.join('..', '..'));
    expect(defaultPackageDir(path.join(root, 'apps', 'web'))).toBe(path.join('..', '..', 'docs', 'handover'));
  });

  it('falls back to docs/handover when nothing is found', () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'handover-defdir-')));
    tmpDirs.push(root);
    expect(defaultPackageDir(root)).toBe('docs/handover');
  });
});
