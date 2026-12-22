#!/usr/bin/env node
import { enableCompileCache } from 'node:module';

// Node keeps the compiled code between runs; the import has to come after to benefit from it.
enableCompileCache?.();
const { runCli } = await import('./commands.js');

runCli(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
