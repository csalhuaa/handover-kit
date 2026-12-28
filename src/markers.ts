/**
 * Pending markers written inside the documents. Browser-safe: the web UI uses this file too.
 *
 * - `[por confirmar: ¿question?]`   only a person can answer it; it goes to their inbox.
 * - `[por verificar: what is missing]`  a step nobody ran yet; the agent checks it or states the limitation.
 * - `[por confirmar]` with no question  says nothing to whoever reads it; the agent has to clear it.
 */
export type MarkerKind = 'question' | 'verify' | 'unclear';

export interface PendingMarker {
  kind: MarkerKind;
  /** The marker as written, brackets included. */
  raw: string;
  /** The question, or what is missing to verify; empty when the marker says nothing. */
  text: string;
  index: number;
}

const BRACKETED = /\[(por confirmar|to be confirmed|por verificar|to be verified)\b([^\]\n]*)\]/gi;
/**
 * Loose leftovers outside brackets. TODO and TBD count only in capitals: "todo" is an ordinary Spanish word.
 * "Por confirmar" without brackets is not a marker: it may be the real name of a screen or a section.
 */
const LOOSE = /\[(?:pending|todo)\]|\btodo:|\btbd\b/gi;
const LOOSE_CAPS = /\bTODO\b/g;
const MIN_QUESTION = 12;

function inlineCodeRanges(line: string): Array<[number, number]> {
  return [...line.matchAll(/(`+)(?!`).*?[^`]\1(?!`)/g)].map((m) => [m.index, m.index + m[0].length]);
}

export function findMarkers(line: string): PendingMarker[] {
  const found: PendingMarker[] = [];
  for (const m of line.matchAll(BRACKETED)) {
    const text = m[2].replace(/^\s*:?\s*/, '').replace(/\s+/g, ' ').trim();
    const verify = /verif/i.test(m[1]);
    const clear = verify ? text.length > 3 : text.includes('?') && text.length >= MIN_QUESTION;
    found.push({ kind: clear ? (verify ? 'verify' : 'question') : 'unclear', raw: m[0], text, index: m.index });
  }
  const code = inlineCodeRanges(line);
  for (const re of [LOOSE, LOOSE_CAPS]) {
    for (const m of line.matchAll(re)) {
      const end = m.index + m[0].length;
      if (found.some((f) => m.index < f.index + f.raw.length && end > f.index)) continue;
      // `TODO` quoted as code talks about the source code, it is not a gap of the document.
      if (!m[0].startsWith('[') && code.some(([a, b]) => m.index >= a && end <= b)) continue;
      found.push({ kind: 'unclear', raw: m[0], text: '', index: m.index });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

/** Only the bracketed markers: what the reader shows as something that can be answered. */
export const findBracketedMarkers = (line: string): PendingMarker[] => findMarkers(line).filter((m) => /^\[(?:por|to be) /i.test(m.raw));

/** Two markers ask the same when their question matches, whatever the case and spacing. */
export const sameQuestion = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
