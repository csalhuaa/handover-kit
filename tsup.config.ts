import { execFileSync } from 'node:child_process';
import { defineConfig } from 'tsup';

/** Short commit hash of the checkout being built, or undefined outside git. */
function gitShortHash(): string | undefined {
  try {
    const out = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{4,40}$/i.test(out) ? out : undefined;
  } catch {
    return undefined;
  }
}

// Honors SOURCE_DATE_EPOCH so reproducible builds can pin the date.
const epoch = Number(process.env.SOURCE_DATE_EPOCH);
const builtAt = new Date(Number.isFinite(epoch) && epoch > 0 ? epoch * 1000 : Date.now());
const buildInfo = { commit: gitShortHash(), date: builtAt.toISOString().slice(0, 10) };

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  target: 'node22',
  outDir: 'dist',
  clean: true,
  dts: true,
  shims: true,
  define: { __HANDOVER_BUILD__: JSON.stringify(buildInfo) },
});
