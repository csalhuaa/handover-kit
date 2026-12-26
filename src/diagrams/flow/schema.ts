import YAML from 'yaml';
import { z } from 'zod';
import type { Locale } from '../../config.js';
import { flowStrings, type FlowStrings } from './strings.js';

/** A box in percent of the original screenshot. */
export interface PercentBox {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface Answer {
  texto: string;
  ir?: number;
  fin?: string;
}

export interface RolesStep {
  rol: string;
  accion: string;
  pantalla?: string;
  seccion?: string;
  pregunta?: { texto: string; respuestas: Answer[] };
}

export interface RolesFlow {
  tipo: 'roles';
  titulo: string;
  roles: string[];
  pasos: RolesStep[];
  /** Text of the end mark after the last step (default "Fin"). */
  fin?: string;
}

export interface ScreenStep {
  captura: string;
  pantalla: string;
  accion: string;
  seccion?: string;
  recorte?: PercentBox;
  marca?: PercentBox;
}

export interface ScreensFlow {
  tipo: 'recorrido';
  titulo: string;
  rol: string;
  objetivo: string;
  pasos: ScreenStep[];
  resultado: string;
}

export type FlowSpec = RolesFlow | ScreensFlow;

export const FLOW_LIMITS = { roles: [2, 5], rolesSteps: [3, 8], screenSteps: [3, 6] } as const;

/** Problems of a flow file, already localized and one per line. */
export class FlowError extends Error {
  constructor(public readonly problems: string[]) {
    super(problems.join('\n'));
    this.name = 'FlowError';
  }
}

const text = (max: number) => z.string().trim().min(1).max(max);
const percent = z.number().min(0).max(100);
const box = z.object({ x: percent, y: percent, ancho: z.number().gt(0).max(100), alto: z.number().gt(0).max(100) }).strict();
const anchor = z.string().trim().min(1).max(80);

const rolesSchema = z
  .object({
    tipo: z.literal('roles'),
    titulo: text(90),
    roles: z.array(text(30)).min(FLOW_LIMITS.roles[0]).max(FLOW_LIMITS.roles[1]),
    pasos: z
      .array(
        z
          .object({
            rol: text(30),
            accion: text(80),
            pantalla: text(50).optional(),
            seccion: anchor.optional(),
            pregunta: z
              .object({
                texto: text(60),
                respuestas: z
                  .array(z.object({ texto: text(40), ir: z.number().int().optional(), fin: text(60).optional() }).strict())
                  .min(2)
                  .max(2),
              })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .min(FLOW_LIMITS.rolesSteps[0])
      .max(FLOW_LIMITS.rolesSteps[1]),
    fin: text(60).optional(),
  })
  .strict();

const screensSchema = z
  .object({
    tipo: z.literal('recorrido'),
    titulo: text(90),
    rol: text(30),
    objetivo: text(120),
    pasos: z
      .array(
        z
          .object({
            captura: text(260),
            pantalla: text(50),
            accion: text(90),
            seccion: anchor.optional(),
            recorte: box.optional(),
            marca: box.optional(),
          })
          .strict(),
      )
      .min(FLOW_LIMITS.screenSteps[0])
      .max(FLOW_LIMITS.screenSteps[1]),
    resultado: text(200),
  })
  .strict();

function fieldPath(parts: ReadonlyArray<PropertyKey>, s: FlowStrings): string {
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === 'pasos' && typeof parts[i + 1] === 'number') {
      out.push(s.errors.step((parts[i + 1] as number) + 1));
      i++;
    } else if (typeof parts[i] === 'number') {
      out.push(`#${(parts[i] as number) + 1}`);
    } else out.push(String(parts[i]));
  }
  return out.join(', ') || s.errors.root();
}

function valueAt(raw: unknown, parts: ReadonlyArray<PropertyKey>): unknown {
  return parts.reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<PropertyKey, unknown>)[k] : undefined), raw);
}

function describe(issue: z.core.$ZodIssue, raw: unknown, s: FlowStrings): string {
  const e = s.errors;
  let message: string;
  if (issue.code === 'invalid_type') {
    message = valueAt(raw, issue.path) === undefined ? e.missing() : e.type(e.types[issue.expected] ?? issue.expected);
  } else if (issue.code === 'too_small' || issue.code === 'too_big') {
    if (issue.origin === 'array' || issue.origin === 'string') {
      const unit = issue.origin === 'array' ? e.units.items : e.units.chars;
      message = issue.code === 'too_small' ? e.atLeast(Number(issue.minimum), unit) : e.atMost(Number(issue.maximum), unit);
    } else message = e.range();
  } else if (issue.code === 'unrecognized_keys') {
    message = e.unknownKey(issue.keys.join(', '));
  } else message = issue.message;
  return `  - ${fieldPath(issue.path, s)}: ${message}`;
}

function checkRoles(flow: RolesFlow, s: FlowStrings): string[] {
  const e = s.errors;
  const out: string[] = [];
  const at = (parts: PropertyKey[], message: string) => out.push(`  - ${fieldPath(parts, s)}: ${message}`);
  flow.roles.forEach((role, i) => {
    if (flow.roles.indexOf(role) !== i) at(['roles', i], e.duplicateRole(role));
    else if (!flow.pasos.some((p) => p.rol === role)) at(['roles', i], e.unusedRole(role));
  });
  const n = flow.pasos.length;
  flow.pasos.forEach((step, i) => {
    if (!flow.roles.includes(step.rol)) at(['pasos', i, 'rol'], e.unknownRole(step.rol, flow.roles.join(', ')));
    step.pregunta?.respuestas.forEach((answer, a) => {
      const where = ['pasos', i, 'pregunta', 'respuestas', a];
      if ((answer.ir === undefined) === (answer.fin === undefined)) at(where, e.goOrEnd());
      else if (answer.ir !== undefined && (answer.ir < 1 || answer.ir > n)) at(where, e.goOut(answer.ir, n));
      else if (answer.ir === i + 1) at(where, e.goSelf());
    });
  });
  if (out.length > 0) return out;
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const i = queue.shift()!;
    for (const next of nextSteps(flow, i)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  for (let i = 0; i < n; i++) if (!seen.has(i)) at(['pasos', i], e.unreachable(i + 1));
  return out;
}

/** Indexes (0-based) of the steps that can follow step `i`. */
export function nextSteps(flow: RolesFlow, i: number): number[] {
  const q = flow.pasos[i].pregunta;
  if (q) return q.respuestas.flatMap((a) => (a.ir === undefined ? [] : [a.ir - 1]));
  return i + 1 < flow.pasos.length ? [i + 1] : [];
}

function checkScreens(flow: ScreensFlow, s: FlowStrings): string[] {
  const out: string[] = [];
  flow.pasos.forEach((step, i) => {
    for (const key of ['recorte', 'marca'] as const) {
      const b = step[key];
      if (b && (b.x + b.ancho > 100.001 || b.y + b.alto > 100.001)) {
        out.push(`  - ${fieldPath(['pasos', i, key], s)}: ${s.errors.boxOut()}`);
      }
    }
  });
  return out;
}

/** Parses and validates the YAML of a `.flujo.yaml`; throws `FlowError` with every problem found. */
export function parseFlow(source: string, locale: Locale): FlowSpec {
  const s = flowStrings(locale);
  let raw: unknown;
  try {
    raw = YAML.parse(source.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new FlowError([`  - ${s.errors.yaml((err as Error).message.split('\n')[0])}`]);
  }
  const tipo = raw && typeof raw === 'object' ? (raw as { tipo?: unknown }).tipo : undefined;
  if (tipo !== 'roles' && tipo !== 'recorrido') throw new FlowError([`  - ${s.errors.kind()}`]);
  const parsed = (tipo === 'roles' ? rolesSchema : screensSchema).safeParse(raw);
  if (!parsed.success) throw new FlowError(parsed.error.issues.map((issue) => describe(issue, raw, s)));
  const flow = parsed.data as FlowSpec;
  const problems = flow.tipo === 'roles' ? checkRoles(flow, s) : checkScreens(flow, s);
  if (problems.length > 0) throw new FlowError(problems);
  return flow;
}
