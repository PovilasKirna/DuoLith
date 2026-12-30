import type { SentImport } from './progress-sent';

export const GUEST_KEY = 'gandrius-guest';

/** Who this browser is for the server, apart from its cookie, which this code can't see. */
export type Guest = {
  /** Finds the guest again without a cookie. Null once they have joined an account, or were left out of one. */
  key: string | null;
  /**
   * Progress that the server has no events for, until the server has it. The events up to `upTo` are in it: they are
   * kept until then, in case the server refuses the import.
   */
  import: (SentImport & { upTo: number }) | null;
  /** The learner whose account someone signed in to here, when that isn't the guest. */
  account?: string;
  /** Whether to add the guest's progress to that account, once the learner has said so. */
  add?: boolean;
  /** Whether it was added. */
  isJoined?: boolean;
  /** The ids that the server has given this guest. More than one when it had lost them. */
  learners?: string[];
  /** The sign-in ended before we knew what happened to them. The server can have ended their key by then. */
  isBack?: boolean;
  /** By then they had said yes, and the import went along. If the key has ended, the account has it. */
  isImportSent?: boolean;
};

/** Someone signed in, and has to say what happens to the progress that this browser had. */
export const isAsked = (guest: Guest | null) =>
  !!guest?.key && guest.account !== undefined && guest.add === undefined;

/** They have said so, but the server hasn't heard yet. */
export const isAnswered = (guest: Guest | null) => !!guest?.key && guest.add !== undefined;

export function newGuest(old: Guest['import'] = null): Guest {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return { key, import: old };
}

export function readGuest(storage: Storage): Guest | null {
  try {
    const guest: Guest | null = JSON.parse(storage.getItem(GUEST_KEY) ?? 'null');
    return typeof guest?.key === 'string' || guest?.key === null ? guest : null;
  } catch {
    return null;
  }
}

export function saveGuest(storage: Storage, guest: Guest): Guest {
  storage.setItem(GUEST_KEY, JSON.stringify(guest));
  return guest;
}
