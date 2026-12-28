#!/usr/bin/env node
import "./chunk-GN25QER5.js";

// src/cli.ts
import { enableCompileCache } from "module";
enableCompileCache?.();
var { runCli } = await import("./commands-DLAGFCFA.js");
runCli(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
);
