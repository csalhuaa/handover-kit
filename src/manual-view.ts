/** What changes in the screenshots of a user manual when its view changes (CLI `manual` and the interface). */
import type { Locale } from './config.js';
import { getStrings } from './i18n.js';
import type { ManualView } from './manifest.js';
import { listWebShots } from './recapture/run.js';

export interface ViewChange {
  /** Screenshots that must be taken again (or dropped) because of the new view. */
  retake: string[];
  message: string;
}

export async function viewChange(docDir: string, from: ManualView, to: ManualView, locale: Locale): Promise<ViewChange> {
  const s = getStrings(locale).manualView;
  if (from === to) return { retake: [], message: s.same };
  let shots: Awaited<ReturnType<typeof listWebShots>>;
  try {
    shots = await listWebShots(docDir, locale);
  } catch {
    return { retake: [], message: s.unreadable };
  }
  // Shots that say no device follow the view of the manual.
  const follow = (from === 'phone') !== (to === 'phone') ? shots.filter((x) => x.phone === undefined).map((x) => x.name) : [];
  // Phone shots asked for by name have no place in a manual that shows only the computer, and the other way round.
  const drop = shots.filter((x) => (to === 'computer' && x.phone === true) || (to === 'phone' && x.phone === false)).map((x) => x.name);
  const lines: string[] = [];
  if (follow.length) lines.push(s.retake(follow, to === 'phone'));
  if (drop.length) lines.push(s.drop(drop, to === 'phone'));
  if (to === 'computer-phone') lines.push(s.addPhone);
  if (to === 'computer' && from !== 'computer') lines.push(s.removeSection);
  if (lines.length === 0) lines.push(s.nothing);
  return { retake: [...follow, ...drop], message: lines.join(' ') };
}
