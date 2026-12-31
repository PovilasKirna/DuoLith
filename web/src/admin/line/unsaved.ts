import type { WrittenLine } from '@/api/admin';

/** What someone has written and not saved, with the version of the line that they started from. */
export type Unsaved = {
  version: number;
  written: WrittenLine;
  /** Where a new line goes, such as `practice-2`. */
  place?: string;
};

const nameOf = (learner: string, lineId: string) => `gandrius-line-${learner}-${lineId}`;

/** Signing in again leads away from the page. What was typed waits in this tab. */
export function keepUnsaved(learner: string, lineId: string, unsaved: Unsaved | null) {
  try {
    const name = nameOf(learner, lineId);
    if (unsaved) sessionStorage.setItem(name, JSON.stringify(unsaved));
    else sessionStorage.removeItem(name);
  } catch {} // Then it only lasts as long as the page.
}

export function findUnsaved(learner: string, lineId: string): Unsaved | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(nameOf(learner, lineId)) ?? 'null');
    return typeof kept?.version === 'number' && typeof kept.written?.en === 'string' ? kept : null;
  } catch {
    return null;
  }
}
