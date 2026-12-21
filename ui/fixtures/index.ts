import type { FileSnippet, InboxResponse, StateResponse } from '../../src/ui/contract';
import filesJson from './files.json';
import inboxJson from './inbox.json';
import stateJson from './state.json';

// Si estos JSON dejan de cumplir el contrato, `pnpm typecheck` falla.
export const state: StateResponse = stateJson as StateResponse;
export const inbox: InboxResponse = inboxJson as InboxResponse;
export const files: Record<string, { startLine: number; lines: string[] }> = filesJson;

const hoy = (iso: string, now: Date): string => {
  const d = new Date(iso);
  const r = new Date(now);
  r.setHours(d.getHours(), d.getMinutes(), 0, 0);
  return r.toISOString();
};

/** El estado con fechas relativas a ahora, para que la pantalla diga «Hoy» y «hace 2 min». */
export function freshState(now = new Date()): StateResponse {
  return {
    ...state,
    seal: { ...state.seal, checkedAt: new Date(now.getTime() - 2 * 60_000).toISOString() },
    folios: state.folios.map((f) => ({ ...f, lastBuildAt: f.lastBuildAt ? hoy(f.lastBuildAt, now) : null })),
  };
}

export function snippet(path: string, line: number, context: number, sha256: (text: string) => string): FileSnippet | null {
  const f = files[path];
  if (!f || line < f.startLine || line >= f.startLine + f.lines.length) return null;
  const from = Math.max(f.startLine, line - context);
  const to = Math.min(f.startLine + f.lines.length - 1, line + context);
  return {
    file: path,
    startLine: from,
    lines: f.lines.slice(from - f.startLine, to - f.startLine + 1),
    sha256: sha256(f.lines[line - f.startLine]),
  };
}
