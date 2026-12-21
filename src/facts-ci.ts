import YAML, { isMap, isScalar, LineCounter } from 'yaml';
import type { CiJob } from './facts-types.js';
import { certain, markUncertain, oneLine, redactCommand } from './facts-util.js';

export function isGithubWorkflow(rel: string): boolean {
  return /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i.test(rel);
}
export function isGitlabCi(rel: string): boolean {
  return /(^|\/)\.gitlab-ci\.ya?ml$/i.test(rel);
}

const GITLAB_RESERVED = new Set(['stages', 'variables', 'default', 'include', 'workflow', 'image', 'services', 'cache', 'before_script', 'after_script', 'pages']);

function keyLine(lc: LineCounter, node: unknown, key: string): number {
  if (!isMap(node)) return 1;
  const pair = node.items.find((p) => isScalar(p.key) && String(p.key.value) === key);
  const range = pair && isScalar(pair.key) ? pair.key.range : undefined;
  return range ? lc.linePos(range[0]).line : 1;
}

function parse(text: string): { doc: YAML.Document.Parsed; lc: LineCounter } | null {
  const lc = new LineCounter();
  try {
    const doc = YAML.parseDocument(text, { lineCounter: lc, merge: true, prettyErrors: false });
    return doc.errors.length > 0 ? null : { doc, lc };
  } catch {
    return null;
  }
}

/** GitHub Actions: jobs and the names of their steps. `run` is shown only as its first line, redacted. */
export function parseGithubWorkflow(text: string, file: string): CiJob[] {
  const parsed = parse(text);
  if (!parsed) return [];
  const { doc, lc } = parsed;
  const js = doc.toJS({ maxAliasCount: -1 }) as Record<string, unknown> | null;
  const jobs = js?.jobs;
  if (!jobs || typeof jobs !== 'object') return [];
  // `on` parses as boolean true under YAML 1.1; with the 1.2 core schema it stays "on".
  const onRaw = js?.on ?? (js as Record<string, unknown>)?.true;
  const triggers = typeof onRaw === 'string' ? [onRaw] : Array.isArray(onRaw) ? onRaw.map(String) : onRaw && typeof onRaw === 'object' ? Object.keys(onRaw) : [];
  const jobsNode = doc.get('jobs', true);
  const out: CiJob[] = [];
  for (const [id, raw] of Object.entries(jobs as Record<string, unknown>)) {
    const job = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const u = certain();
    const stepsNode = isMap(jobsNode) ? (jobsNode.get(id, true) as unknown) : undefined;
    const stepsSeq = isMap(stepsNode) ? stepsNode.get('steps', true) : undefined;
    const steps = Array.isArray(job.steps) ? job.steps : [];
    const runsOnRaw = job['runs-on'];
    const runsOn = typeof runsOnRaw === 'string' ? runsOnRaw : runsOnRaw !== undefined ? oneLine(JSON.stringify(runsOnRaw)) : undefined;
    if (typeof job.uses === 'string') markUncertain(u, `el job reutiliza un workflow (${job.uses}) cuyos pasos no se leen`, ['steps']);
    out.push({
      system: 'github-actions',
      id,
      ...(typeof job.name === 'string' ? { name: job.name } : {}),
      ...(runsOn ? { runsOn } : {}),
      triggers,
      file,
      line: keyLine(lc, jobsNode, id),
      steps: steps.map((s, i) => {
        const step = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
        const itemNode = stepsSeq && typeof stepsSeq === 'object' && 'items' in stepsSeq ? (stepsSeq as { items: Array<{ range?: [number, number, number] }> }).items[i] : undefined;
        return {
          line: itemNode?.range ? lc.linePos(itemNode.range[0]).line : 1,
          ...(typeof step.name === 'string' ? { name: step.name } : {}),
          ...(typeof step.uses === 'string' ? { uses: step.uses } : {}),
          ...(typeof step.run === 'string' ? { run: redactCommand(oneLine(step.run, 200)) } : {}),
        };
      }),
      ...u,
    });
  }
  return out;
}

/** GitLab CI: top-level jobs (keys with `script`), their stage and script lines. */
export function parseGitlabCi(text: string, file: string): CiJob[] {
  const parsed = parse(text);
  if (!parsed) return [];
  const { doc, lc } = parsed;
  const js = doc.toJS({ maxAliasCount: -1 }) as Record<string, unknown> | null;
  if (!js || typeof js !== 'object') return [];
  const includes = js.include;
  const out: CiJob[] = [];
  for (const [id, raw] of Object.entries(js)) {
    if (GITLAB_RESERVED.has(id) || id.startsWith('.') || !raw || typeof raw !== 'object') continue;
    const job = raw as Record<string, unknown>;
    if (job.script === undefined && job.trigger === undefined && job.extends === undefined) continue;
    const u = certain();
    if (job.extends !== undefined) markUncertain(u, `el job usa extends (${oneLine(JSON.stringify(job.extends))}): puede heredar pasos de otra plantilla`, ['steps']);
    if (includes !== undefined) markUncertain(u, 'el archivo usa include: su contenido no se lee', ['steps']);
    const script = Array.isArray(job.script) ? job.script : typeof job.script === 'string' ? [job.script] : [];
    out.push({
      system: 'gitlab-ci',
      id,
      ...(typeof job.stage === 'string' ? { stage: job.stage } : {}),
      triggers: [],
      file,
      line: keyLine(lc, doc.contents, id),
      steps: script.map((s) => ({ line: keyLine(lc, doc.get(id, true), 'script'), run: redactCommand(oneLine(String(s), 200)) })),
      ...u,
    });
  }
  return out;
}
