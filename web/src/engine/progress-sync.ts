import { type Guest, isAnswered, isAsked, newGuest, readGuest, saveGuest } from './guest';
import type { Outbox, ProgressEvent } from './outbox';
import { progressToImport, type SentImport, type Snapshot } from './progress-sent';
import type { ProgressSource } from './progress-store';

/* Keeps the server's copy of the progress up to date. See docs/design/guest-progress.md and docs/design/sign-in.md. */

/** Everything here throws when it didn't work, and can then be tried again later. */
export type ProgressServer = {
  /** Null when the browser has no cookie that the server knows. */
  read(): Promise<Snapshot | null>;
  /**
   * Finds the guest that has this key, or makes a new one, and sets the cookie that the other requests need. A key has
   * ended when the guest has an account now, or was erased.
   */
  identify(guestKey: string): Promise<Snapshot | 'ended'>;
  /** Refused when one of the events makes no sense. Throws when the cookie isn't this learner's. */
  send(events: ProgressEvent[], learner: string): Promise<Snapshot | 'refused'>;
  /** Refused when the learner already has progress. */
  import(sent: SentImport): Promise<Snapshot | 'refused'>;
  /**
   * Settles what happens to a guest whose browser signed in to someone's account. "Ask" changes nothing: the learner has
   * to say whether to add the guest's progress. Safe to repeat.
   */
  join(
    guestKey: string,
    account: string,
    add?: boolean,
  ): Promise<'ask' | 'joined' | 'left-out' | 'no account'>;
};

const LOCK = 'gandrius-progress';
const MAX_EVENTS = 200;
/** Browsers refuse a request of more than 64 KiB that has to go on after the page is closed. */
const MAX_BYTES = 60_000;

type Options = {
  store: ProgressSource;
  outbox: Outbox;
  /** Another outbox, for what a guest did when someone has signed in, until it's clear what happens to it. */
  aside: Outbox;
  server: ProgressServer;
  storage?: Storage;
};

/**
 * Every browser that can show the app has locks and random ids, but not on an address without https, such as that of a
 * computer on the same network.
 */
export const canSync = (storage: Storage | null): storage is Storage =>
  storage !== null && navigator.locks !== undefined;

export type ProgressSync = {
  /** Sends what is waiting. */
  send(): Promise<void>;
  /** Says whether to add the guest's progress to the account that someone signed in to. See `isAsked`. */
  answer(add: boolean): Promise<void>;
};

/**
 * Sends what is waiting, now and when the page is hidden. Call this before anything is recorded, because it decides what
 * an import has to contain.
 */
export function startSync({ store, outbox, aside, server, storage = localStorage }: Options): ProgressSync {
  const progress = () => store.getSnapshot().progress;
  const newImport = () => ({
    id: crypto.randomUUID(),
    progress: progressToImport(progress()),
    upTo: progress().updatedAt,
  });

  const save = (guest: Guest) => saveGuest(storage, guest);

  /** Another tab may have changed it since we last looked. */
  function guest(): Guest {
    const isOld = progress().updatedAt > 0 && progress().revision === 0;
    return readGuest(storage) ?? save(newGuest(isOld ? newImport() : null));
  }

  /** The learner that the cookie belongs to, as far as this tab knows. */
  let learner: string | null = null;

  /**
   * Whoever uses this browser next starts from nothing. But a guest whose progress never went to the account that someone
   * signed in to is still here afterwards.
   */
  function forget() {
    const { key, account, import: old } = guest();
    outbox.clear();
    if (key !== null && account !== undefined) {
      aside.moveTo(outbox);
      save({ key, import: old, isKnown: true });
    } else {
      aside.clear();
      save(newGuest());
    }
    store.startAgain();
  }

  /** What the guest of this browser did stays with them until it's clear whether it goes to this account. */
  async function settleGuest(account: string): Promise<'joined' | 'settled' | 'no account'> {
    const before = guest().account;
    if (before !== undefined && before !== account) forget();
    const { key, add, import: old, account: known } = guest();
    if (key === null || isAsked(guest())) return 'settled';
    const outcome = await server.join(key, account, add);
    if (outcome === 'no account') return outcome;
    if (known === undefined) outbox.moveTo(aside);
    if (outcome === 'ask') {
      save({ key, import: old, account });
      return 'settled';
    }
    // The account keeps its own settings.
    if (outcome === 'joined') aside.moveTo(outbox, ({ kind }) => kind !== 'settings');
    aside.clear();
    save({ key: null, import: outcome === 'joined' ? old : null, account });
    return outcome === 'joined' ? outcome : 'settled';
  }

  function keepNewer(found: Snapshot): Snapshot {
    if (found.revision < progress().revision) {
      // The server had lost this guest, and made a new one. What is here becomes the new one's progress.
      if (found.revision === 0) save({ ...guest(), import: newImport() });
      store.forgetRevision();
    }
    return found;
  }

  /** Null when there's nothing worth saving yet. */
  async function find(): Promise<Snapshot | null> {
    const known = await server.read();
    if (known) {
      store.look();
      if (known.learner === progress().learner && !isAnswered(guest())) return keepNewer(known);
      const outcome = await settleGuest(known.learner);
      if (outcome === 'no account') return keepNewer(known);
      // Joining has changed their progress.
      return outcome === 'joined' ? server.read() : known;
    }
    // Signed out by the server. Whoever it was can sign in again, or was erased.
    if (guest().account !== undefined) forget();
    const { key, import: old, isKnown } = guest();
    if (key === null || (!old && !isKnown && outbox.isEmpty() && progress().revision === 0)) return null;
    const found = await server.identify(key);
    if (found === 'ended') {
      forget();
      return null;
    }
    store.look();
    return keepNewer(found);
  }

  async function identify(): Promise<string | null> {
    const found = await find();
    if (found) store.takeOver(found);
    return found?.learner ?? null;
  }

  async function sendImport(to: string) {
    const current = guest();
    if (!current.import || isAsked(current)) return;
    const { upTo, ...sent } = current.import;
    const snapshot = await server.import({ ...sent, learner: to });
    if (snapshot !== 'refused') outbox.removeUpTo(upTo);
    // Someone can have signed in meanwhile in another tab, and then it's not theirs.
    else if ((await server.read())?.learner !== to) throw new Error('The cookie belongs to someone else');
    save({ ...current, import: null });
    if (snapshot !== 'refused') store.takeOver(snapshot);
  }

  async function sendEvents(from: string) {
    let atOnce = MAX_EVENTS;
    for (;;) {
      const waiting = outbox.oldest(atOnce, MAX_BYTES);
      if (!waiting.size) return;
      const snapshot = await server.send([...waiting.values()], from);
      if (snapshot !== 'refused') {
        outbox.remove(waiting.keys());
        store.takeOver(snapshot);
      } else if (atOnce > 1) {
        // One of them is wrong. That's a mistake in this code, and must not hold up the others.
        atOnce = 1;
      } else {
        // Without what the learner typed.
        for (const { id, kind } of waiting.values()) console.error('The server refused an event', kind, id);
        const saved = await server.read();
        if (!saved) throw new Error('The cookie is gone');
        outbox.remove(waiting.keys());
        store.undoRefused(saved);
      }
    }
  }

  async function sendAll() {
    learner ??= await identify();
    if (learner === null) return;
    await sendImport(learner);
    await sendEvents(learner);
  }

  let running: Promise<void> | null = null;
  let isAskedAgain = false;

  async function run() {
    do {
      isAskedAgain = false;
      // One tab at a time, so that events arrive in order, and what the server answers is never older than what we have.
      await navigator.locks.request(LOCK, sendAll);
    } while (isAskedAgain);
  }

  function send(): Promise<void> {
    if (navigator.onLine === false) return Promise.resolve();
    isAskedAgain = true;
    running ??= run()
      .catch(() => {
        // Everything stays in the outbox until the next time. Perhaps the cookie is gone, or someone else's by now, so
        // start from there.
        learner = null;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  function answer(add: boolean): Promise<void> {
    if (isAsked(guest())) save({ ...guest(), add });
    learner = null;
    return send();
  }

  try {
    guest();
  } catch {
    // Storage is full, so progress lasts until the page is closed.
    return { send: () => Promise.resolve(), answer: () => Promise.resolve() };
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void send();
  });
  void send();
  return { send, answer };
}
