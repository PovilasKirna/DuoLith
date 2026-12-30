/** The last code that was sent. The learner looks it up in another app, and a phone can close the page meanwhile. */
export type SentCode = {
  email: string;
  /** Until then, the API sends no other one to this address. */
  waitUntil: number;
  worksUntil: number;
  /** Used, or tried too often. */
  hasEnded?: boolean;
};

const KEY = 'gandrius-code';
const PAUSE = 60_000;
const LIFETIME = 10 * 60_000;

export const justSent = (email: string): SentCode => ({
  email,
  waitUntil: Date.now() + PAUSE,
  worksUntil: Date.now() + LIFETIME,
});

/** Null when there's none that can still work. */
export function readSentCode(): SentCode | null {
  try {
    const sent: SentCode | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return sent && sent.worksUntil > Date.now() ? sent : null;
  } catch {
    return null;
  }
}

/** Only this tab has it, and only until it's closed. */
export function saveSentCode(sent: SentCode | null) {
  try {
    if (sent) sessionStorage.setItem(KEY, JSON.stringify(sent));
    else sessionStorage.removeItem(KEY);
  } catch {
    // It works without, as long as the page stays open.
  }
}
