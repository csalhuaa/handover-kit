import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import type { Locale } from '../../config.js';
import { redactCommand } from '../../facts-util.js';
import { getStrings } from '../../i18n.js';
import { isDocumentType, type LoadedPackage } from '../../manifest.js';
import { spawnTrackedStream, type TrackedStreamHandle } from '../../proc.js';
import { kitRoot } from '../../sbom-hints.js';
import type { ActionEvent, KitAction } from '../contract.js';

const ALLOWED_ACTION_NAMES = new Set<KitAction['name']>([
  'sync',
  'build',
  'check',
  'lint',
  'diagrams',
  'extract-facts',
  'new',
]);

const MAX_RETAINED_RUNS = 20;
const ACTION_TIMEOUT_MS = 10 * 60 * 1000;

export class ActionApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ActionApiError';
  }
}

interface ActionRunRecord {
  runId: string;
  name: KitAction['name'];
  events: ActionEvent[];
  done: boolean;
  listeners: Set<(event: ActionEvent) => void>;
}

export interface ActionRunnerOptions {
  packageDir: string;
  repoDir: string;
  cliEntry?: string;
  onActionState?: (info: { runId: string; name: string; state: 'started' | 'finished' }) => void;
}

export interface ActionRunner {
  start: (pkg: LoadedPackage, payload: unknown) => { runId: string };
  hasRun: (runId: string) => boolean;
  stream: (runId: string, req: http.IncomingMessage, res: http.ServerResponse, locale: Locale) => boolean;
  stopAll: () => void;
}

function isCleanArg(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0') && !/[\r\n]/.test(value);
}

function validateAndBuildArgv(
  pkg: LoadedPackage,
  payload: unknown,
): { name: KitAction['name']; cliArgs: string[] } {
  const ui = getStrings(pkg.config.locale).ui;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ActionApiError(400, ui.actionInvalid('body'));
  }
  const obj = payload as Record<string, unknown>;
  const name = obj.name;
  if (typeof name !== 'string' || !ALLOWED_ACTION_NAMES.has(name as KitAction['name'])) {
    throw new ActionApiError(400, ui.actionInvalid(String(name ?? '')));
  }
  const actionName = name as KitAction['name'];
  const rawArgs = obj.args === undefined ? [] : obj.args;
  if (!Array.isArray(rawArgs) || !rawArgs.every(isCleanArg)) {
    throw new ActionApiError(400, ui.actionInvalid('args'));
  }
  const args = rawArgs as string[];
  const docTypes = new Set(pkg.documents.map((d) => d.type));
  const dirArgs = ['--dir', pkg.dir];

  switch (actionName) {
    case 'sync': {
      const allowed = new Set(['--force', '--dry-run']);
      if (args.length > 2 || args.some((a) => !allowed.has(a))) {
        throw new ActionApiError(400, ui.actionInvalid(`sync ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['sync', ...args, ...dirArgs] };
    }
    case 'build': {
      if (args.length !== 1 || (args[0] !== '--all' && !docTypes.has(args[0]))) {
        throw new ActionApiError(400, ui.actionInvalid(`build ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['build', args[0], ...dirArgs] };
    }
    case 'check': {
      const allowed = new Set(['--final', '--brief']);
      if (args.length > 2 || args.some((a) => !allowed.has(a))) {
        throw new ActionApiError(400, ui.actionInvalid(`check ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['check', ...args, ...dirArgs] };
    }
    case 'lint': {
      if (args.length > 1 || (args.length === 1 && !docTypes.has(args[0]))) {
        throw new ActionApiError(400, ui.actionInvalid(`lint ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['lint', ...args, ...dirArgs] };
    }
    case 'diagrams': {
      if (args.length > 1 || (args.length === 1 && args[0] !== '--force')) {
        throw new ActionApiError(400, ui.actionInvalid(`diagrams ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['diagrams', ...args, ...dirArgs] };
    }
    case 'extract-facts': {
      if (args.length > 0) {
        throw new ActionApiError(400, ui.actionInvalid(`extract-facts ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['extract', 'facts', ...dirArgs] };
    }
    case 'new': {
      if (args.length !== 1 || pkg.mode !== 'manifest' || !isDocumentType(args[0]) || docTypes.has(args[0])) {
        throw new ActionApiError(400, ui.actionInvalid(`new ${args.join(' ')}`));
      }
      return { name: actionName, cliArgs: ['new', args[0], ...dirArgs] };
    }
  }
}

export function createActionRunner(options: ActionRunnerOptions): ActionRunner {
  const { repoDir, onActionState } = options;
  const cliEntry = options.cliEntry ?? path.join(kitRoot(), 'dist', 'cli.js');
  const runs = new Map<string, ActionRunRecord>();
  const runOrder: string[] = [];
  let activeHandle: TrackedStreamHandle | null = null;
  let activeRunId: string | null = null;

  const pushEvent = (record: ActionRunRecord, event: ActionEvent) => {
    record.events.push(event);
    for (const listener of [...record.listeners]) {
      listener(event);
    }
  };

  const pruneRuns = () => {
    while (runOrder.length > MAX_RETAINED_RUNS) {
      const oldest = runOrder[0];
      const rec = runs.get(oldest);
      if (rec && !rec.done) break;
      runOrder.shift();
      runs.delete(oldest);
    }
  };

  const start = (pkg: LoadedPackage, payload: unknown): { runId: string } => {
    const ui = getStrings(pkg.config.locale).ui;
    const { name, cliArgs } = validateAndBuildArgv(pkg, payload);

    if (activeHandle !== null) {
      throw new ActionApiError(409, ui.actionBusy);
    }

    if (!fs.existsSync(cliEntry)) {
      throw new ActionApiError(500, ui.actionMissingCli);
    }

    const runId = randomBytes(12).toString('base64url');
    const record: ActionRunRecord = {
      runId,
      name,
      events: [],
      done: false,
      listeners: new Set(),
    };
    runs.set(runId, record);
    runOrder.push(runId);
    pruneRuns();

    const handle = spawnTrackedStream(process.execPath, [cliEntry, ...cliArgs], {
      cwd: repoDir,
      timeoutMs: ACTION_TIMEOUT_MS,
      onOutput: (stream, text) => {
        pushEvent(record, { type: 'output', stream, text: redactCommand(text) });
      },
    });
    activeHandle = handle;
    activeRunId = runId;
    onActionState?.({ runId, name, state: 'started' });

    void handle.done.then(({ code, error }) => {
      if (error) {
        pushEvent(record, { type: 'output', stream: 'stderr', text: redactCommand(error.message) });
      }
      record.done = true;
      if (activeRunId === runId) {
        activeHandle = null;
        activeRunId = null;
      }
      pushEvent(record, { type: 'exit', code });
      record.listeners.clear();
      onActionState?.({ runId, name, state: 'finished' });
    });

    return { runId };
  };

  const stream = (
    runId: string,
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): boolean => {
    const record = runs.get(runId);
    if (!record) return false;

    const sendEvent = (event: ActionEvent) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    for (const ev of record.events) {
      sendEvent(ev);
    }

    if (record.done) {
      res.end();
      return true;
    }

    const listener = (event: ActionEvent) => {
      sendEvent(event);
      if (event.type === 'exit' && !res.writableEnded) {
        record.listeners.delete(listener);
        res.end();
      }
    };
    record.listeners.add(listener);

    req.on('close', () => {
      record.listeners.delete(listener);
    });
    return true;
  };

  const stopAll = () => {
    if (activeHandle) {
      activeHandle.stop();
      activeHandle = null;
      activeRunId = null;
    }
    for (const rec of runs.values()) {
      rec.listeners.clear();
    }
  };

  const hasRun = (runId: string): boolean => runs.has(runId);

  return { start, hasRun, stream, stopAll };
}
