import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_DIR = 'docs/handover';

/**
 * Package directory used when --dir is not given: the nearest folder walking up from the current one that
 * has a handover.yaml itself (running from inside docs/handover) or holds docs/handover/handover.yaml
 * (running from the repository root or a subfolder); `docs/handover` when none is found.
 */
export function defaultPackageDir(startDir: string = process.cwd()): string {
  let current = path.resolve(startDir);
  for (;;) {
    const candidates = [current, path.join(current, DEFAULT_DIR)];
    for (const candidate of candidates) {
      if (fs.existsSync(path.join(candidate, 'handover.yaml'))) {
        return path.relative(path.resolve(startDir), candidate) || '.';
      }
    }
    const parent = path.dirname(current);
    if (parent === current) return DEFAULT_DIR;
    current = parent;
  }
}
