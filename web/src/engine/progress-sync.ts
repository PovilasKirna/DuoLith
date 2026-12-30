import type { components } from '@/api/schema';
import type { Outbox, ProgressEvent } from './outbox';
import { progressToImport, type Snapshot } from './progress-sent';
import type { ProgressSource } from './progress-store';

/* Keeps the server's copy of the progress up to date. See docs/design/guest-progress.md. */

type Import = components['schemas']['SentImport'];

/** Everything here throws when it didn't work, and can then be tried again later. */
export type ProgressServer = {
  /** Null when the browser has no cookie that the server knows. */
  read(): Promise<Snapshot | null>;
  /** Finds the guest that has this key, or makes a new one, and sets the cookie that the other requests need. */
  identify(guestKey: string): Promise<Snapshot>;
  /** Refused when one of the events makes no sense. */
  send(events: ProgressEvent[]): Promise<Snapshot | 'refused'>;
  /** Refused when the guest already has progress. */
  import(sent: Import): Promise<Snapshot | 'refused'>;
};

export const GUEST_KEY = 'gandrius-guest';
const LOCK = 'gandrius-progress';
const MAX_EVENTS = 200;
/** Browsers refuse a request of more than 64 KiB that has to go on after the page is closed. */
const MAX_BYTES = 60_000;

/**
 * `import` is progress that the server has no events for, until the server has it. The events up to `upTo` are in it:
 * they are kept until then, in case the server refuses the import.
 */
type Guest = { key: string; import: (Import & { upTo: number }) | null };

function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function readGuest(storage: Storage): Guest | null {
  try {
    const guest: Guest | null = JSON.parse(storage.getItem(GUEST_KEY) ?? 'null');
    return typeof guest?.key === 'string' ? guest : null;
  } catch {
    return null;
  }
}

type Options = { store: ProgressSource; outbox: Outbox; server: ProgressServer; storage?: Storage };

/**
 * Every browser that can show the app has locks and random ids, but not on an address without https, such as that of a
 * computer on the same network.
 */
export const canSync = (storage: Storage | null): storage is Storage =>
  storage !== null && navigator.locks !== undefined;

/**
 * Sends what is waiting, now and each time the returned function is called, and when the page is hidden. Call this
 * before anything is recorded, because it decides what an import has to contain.
 */
export function startSync({ store, outbox, server, storage = localStorage }: Options): () => Promise<void> {
  const progress = () => store.getSnapshot().progress;
  const newImport = () => ({
    id: crypto.randomUUID(),
    progress: progressToImport(progress()),
    upTo: progress().updatedAt,
  });

  function saveGuest(guest: Guest) {
    storage.setItem(GUEST_KEY, JSON.stringify(guest));
    return guest;
  }

  /** Another tab may have changed it since we last looked. */
  function guest(): Guest {
    const isOld = progress().updatedAt > 0 && progress().revision === 0;
    return readGuest(storage) ?? saveGuest({ key: newKey(), import: isOld ? newImport() : null });
  }

  let isKnown = false;

  /** Null when there's nothing worth saving yet. */
  async function find(): Promise<Snapshot | null> {
    const known = await server.read();
    if (known) return known;
    const { key, import: old } = guest();
    if (!old && outbox.isEmpty() && progress().revision === 0) return null;
    return server.identify(key);
  }

  async function identify(): Promise<boolean> {
    const found = await find();
    if (!found) return false;
    store.look();
    if (found.revision < progress().revision) {
      // The server had lost this guest, and made a new one. What is here becomes the new one's progress.
      if (found.revision === 0) saveGuest({ ...guest(), import: newImport() });
      store.forgetRevision();
    }
    store.takeOver(found);
    return true;
  }

  async function sendImport() {
    const { key, import: old } = guest();
    if (!old) return;
    const { upTo, ...sent } = old;
    const snapshot = await server.import(sent);
    if (snapshot !== 'refused') outbox.removeUpTo(upTo);
    saveGuest({ key, import: null });
    if (snapshot !== 'refused') store.takeOver(snapshot);
  }

  async function sendEvents() {
    let atOnce = MAX_EVENTS;
    for (;;) {
      const waiting = outbox.oldest(atOnce, MAX_BYTES);
      if (!waiting.size) return;
      const snapshot = await server.send([...waiting.values()]);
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
    isKnown ||= await identify();
    if (!isKnown) return;
    await sendImport();
    await sendEvents();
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

  function sync(): Promise<void> {
    if (navigator.onLine === false) return Promise.resolve();
    isAskedAgain = true;
    running ??= run()
      .catch(() => {
        // Everything stays in the outbox until the next time. Perhaps the cookie is gone, so start from there.
        isKnown = false;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  try {
    guest();
  } catch {
    // Storage is full, so progress lasts until the page is closed.
    return () => Promise.resolve();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void sync();
  });
  void sync();
  return sync;
}
