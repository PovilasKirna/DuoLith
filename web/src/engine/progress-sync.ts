import { GUEST_KEY, type Guest, isAnswered, isAsked, newGuest, readGuest, saveGuest } from './guest';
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
   * ended when the guest has an account now. They are gone when they were left out of one, or erased. Changes nothing
   * while someone is signed in.
   */
  identify(guestKey: string): Promise<Snapshot | 'ended' | 'gone' | 'someone-else'>;
  /** Refused when one of the events makes no sense. Throws when the cookie isn't this learner's. */
  send(events: ProgressEvent[], learner: string): Promise<Snapshot | 'refused'>;
  /** Refused when the learner already has progress. */
  import(sent: SentImport): Promise<Snapshot | 'refused'>;
  /**
   * Settles what happens to a guest whose browser signed in to someone's account. "Ask" changes nothing: the learner has
   * to say whether to add the guest's progress. It always is when we have some that the server can't know about. Safe to
   * repeat. With a yes, an import goes along that the server doesn't have yet.
   */
  join(
    guestKey: string,
    account: string,
    more: { add: boolean | undefined; hasUnsent: boolean; import: SentImport | undefined },
  ): Promise<'ask' | 'joined' | 'left-out' | 'no-account'>;
  /** Only in this browser. "Gone" when it's someone else's by now. */
  signOut(learner: string): Promise<'done' | 'gone'>;
  /** Marks the account as deleted, everywhere. */
  deleteAccount(learner: string): Promise<'done' | 'gone' | 'sign-in-again'>;
};

const LOCK = 'gandrius-progress';
const MAX_EVENTS = 200;
/** Browsers refuse a request of more than 64 KiB that has to go on after the page is closed. */
const MAX_BYTES = 60_000;
/** After this long, the learner can have done something on another device. */
const LOOK_AGAIN_AFTER = 5 * 60_000;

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
  /** Whether someone has to say if a guest's progress goes to the account that they signed in to. */
  isAsked(): boolean;
  /** Calls back when that can have changed, also in another tab. */
  subscribe(listener: () => void): () => void;
  answer(add: boolean): Promise<void>;
  leave(options: LeaveOptions): Promise<LeaveResult>;
};

export type LeaveOptions = {
  /** Whose account was on the screen. */
  learner: string;
  /** Also deletes the account. */
  isDeleting?: boolean;
  /** Signs out even if that loses something that couldn't be sent. */
  isForced?: boolean;
};

/** Only after "done" is the browser empty. With "gone", that account wasn't signed in here any more. */
export type LeaveResult = 'done' | 'gone' | 'unsent' | 'sign-in-again' | 'failed';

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

  const listeners = new Set<() => void>();
  const tellListeners = () => {
    for (const listener of listeners) listener();
  };
  const onStorage = ({ key }: StorageEvent) => {
    if (key === GUEST_KEY || key === null) tellListeners();
  };

  function save(guest: Guest): Guest {
    saveGuest(storage, guest);
    tellListeners();
    return guest;
  }

  /** Another tab may have changed it since we last looked. */
  function guest(): Guest {
    const isOld = progress().updatedAt > 0 && progress().revision === 0;
    return readGuest(storage) ?? save(newGuest(isOld ? newImport() : null));
  }

  /** The learner that the cookie belongs to, as far as this tab knows. */
  let learner: string | null = null;

  /**
   * Puts every waiting event where it belongs. Two tabs can show the progress of two learners for a moment, so the outbox
   * can have events of both.
   */
  function sortOut(cookie: string | null) {
    const place = placeFor(cookie);
    aside.sort(place);
    outbox.sort(place);
  }

  function placeFor(cookie: string | null) {
    const { key, account, isJoined, learners = [] } = guest();
    return ({ kind }: ProgressEvent, by: string | null) => {
      if (by === cookie) return outbox;
      // Someone who has signed out.
      if (by !== null && !learners.includes(by)) return null;
      if (account === undefined) return outbox;
      if (key !== null) return aside;
      // The account keeps its own settings.
      return isJoined && kind !== 'settings' ? outbox : null;
    };
  }

  /** As long as nobody else has signed in, every id is the guest's, or the one that they keep with a new account. */
  function noteGuest(...ids: (string | null)[]) {
    const { learners = [], ...current } = guest();
    const all = new Set([...learners, ...ids.filter((id) => id !== null)]);
    if (current.account === undefined && all.size > learners.length) save({ ...current, learners: [...all] });
  }

  /** It isn't settled yet whether this guest goes to the account. */
  const isGuestWaiting = () => guest().key !== null && guest().account !== undefined;

  /** Something that `forget` would lose. */
  function isAnythingUnsent(): boolean {
    const { add, import: old } = guest();
    if (!outbox.isEmpty()) return true;
    // After a yes, the guest can have joined without us hearing so. What is left here belongs in the account, too.
    return (!isGuestWaiting() || add === true) && (old !== null || !aside.isEmpty());
  }

  /**
   * Whoever uses this browser next starts from nothing. But a guest whose progress never went to the account that someone
   * signed in to is still here afterwards, unless they said no to that.
   */
  function forget() {
    const { key, add, import: old, learners } = guest();
    if (isGuestWaiting() && add !== false) {
      save({ key, import: old, learners, isBack: true, saidYes: add });
      sortOut(null);
    } else {
      outbox.clear();
      aside.clear();
      save(newGuest());
    }
    store.startAgain();
  }

  /** Lessons or answers of the guest. Their first settings are no progress. */
  function hasUnsent(): boolean {
    const { import: old, learners = [] } = guest();
    return old !== null || hasEventsOf((by) => by === null || learners.includes(by));
  }

  const hasEventsOf = (isTheirs: (by: string | null) => boolean) =>
    outbox.some(({ kind }, by) => (kind === 'lesson' || kind === 'answer') && isTheirs(by));

  /**
   * What the guest of this browser did stays with them until it's clear whether it goes to this account. Says "known" when
   * there was nothing to ask the server.
   */
  async function settleGuest(account: string): Promise<'known' | 'settled' | 'no-account'> {
    const before = guest().account;
    if (before !== undefined && before !== account) forget();
    noteGuest(progress().learner);
    const { key, add, import: old, learners } = guest();
    if (key === null || isAsked(guest())) return 'known';
    if (add !== undefined) sortOut(account);
    const added = add && old ? { id: old.id, progress: old.progress } : undefined;
    const outcome = await server.join(key, account, { add, hasUnsent: hasUnsent(), import: added });
    if (outcome === 'no-account') return outcome;
    // The guest can have done more since we asked, and nobody has said yes to that.
    const isMore =
      add === undefined && hasEventsOf((by) => by === null || (by !== account && !!learners?.includes(by)));
    if (outcome === 'ask' || (outcome === 'joined' && isMore)) {
      save({ key, import: old, account, learners });
      return 'settled';
    }
    // The server can have added an empty guest before there was a question. A no is still a no.
    const isJoined = outcome === 'joined' && add !== false;
    if (old && added) aside.removeUpTo(old.upTo);
    // Without a question, it's their own account, which can still be empty.
    save({ key: null, import: isJoined && !added ? old : null, account, isJoined, learners });
    return 'settled';
  }

  function keepNewer(found: Snapshot): Snapshot {
    noteGuest(progress().learner, found.learner);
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
      const { account, learners } = guest();
      // The guest, or someone new who has kept what they did as a guest. This page may not have shown it yet.
      const isGuest = account === undefined && learners?.includes(known.learner);
      if ((isGuest || known.learner === progress().learner) && !isAnswered(guest())) return keepNewer(known);
      const outcome = await settleGuest(known.learner);
      if (outcome === 'no-account') return keepNewer(known);
      // Joining has changed their progress. By now, another tab can even have signed in someone else.
      return outcome === 'settled' ? find() : known;
    }
    if (guest().account !== undefined) {
      if (await server.read()) return find(); // Another tab has just signed someone in.
      // Signed out by the server. Whoever it was can sign in again, or was erased.
      forget();
    }
    const { key, import: old, learners } = guest();
    if (key === null || (!old && !learners && outbox.isEmpty() && progress().revision === 0)) return null;
    const found = await server.identify(key);
    if (found === 'someone-else') return find(); // Another tab has just signed them in.
    const { isBack, saidYes, ...current } = guest();
    if (found === 'ended' || found === 'gone') {
      if (await server.read()) return find();
      if (isBack && old && saidYes) {
        // The yes got through, and the account has the import.
        outbox.removeUpTo(old.upTo);
        save({ ...current, import: null, isBack });
      }
      if (isBack && found === 'ended' && hasUnsent()) {
        // It joined the account without this.
        save({ ...guest(), key: newGuest().key, isBack: undefined });
        return find();
      }
      forget();
      return null;
    }
    if (isBack) save(current);
    store.look();
    return keepNewer(found);
  }

  let askedAt = 0;

  async function identify(): Promise<string | null> {
    const found = await find();
    askedAt = Date.now();
    if (!found) return null;
    sortOut(found.learner);
    store.takeOver(found, guest().account !== undefined);
    return found.learner;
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
      sortOut(from);
      // Another tab can have added something since then that isn't for this account. The next round sorts that out.
      const place = placeFor(from);
      const isTheirs = (event: ProgressEvent, by: string | null) => place(event, by) === outbox;
      const waiting = outbox.oldest(atOnce, MAX_BYTES, isTheirs);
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
        if (saved?.learner !== from) throw new Error('The cookie is gone, or belongs to someone else');
        outbox.remove(waiting.keys());
        store.undoRefused(saved);
      }
    }
  }

  async function sendAll() {
    // Another tab can have signed someone in or out.
    store.look();
    if (isStale || learner !== progress().learner) learner = null;
    isStale = false;
    const current = learner ?? (await identify());
    learner = current;
    if (current === null) return;
    await sendImport(current);
    await sendEvents(current);
  }

  /** What this tab knows about the cookie has to be asked again. */
  let isStale = false;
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
    isStale = true;
    return send();
  }

  /** Under the same lock as sending, so that no answer on its way in another tab can bring the cookie back. */
  async function leaveNow({ learner: shown, isDeleting, isForced }: LeaveOptions): Promise<LeaveResult> {
    isStale = true;
    try {
      await sendAll();
    } catch {
      if (!isDeleting && !isForced && isAnythingUnsent()) return 'unsent';
    }
    // Google can bring in someone else at any time, without the lock. So the server checks whose cookie it is.
    const result = await (isDeleting ? server.deleteAccount(shown) : server.signOut(shown));
    if (result === 'done') forget();
    return result;
  }

  async function leave(options: LeaveOptions): Promise<LeaveResult> {
    if (navigator.onLine === false) return 'failed';
    const result = await navigator.locks
      .request(LOCK, () => leaveNow(options))
      .catch(() => 'failed' as const);
    isStale = true;
    // A guest who never joined the account is back now.
    if (result === 'done' || result === 'gone') await send();
    return result;
  }

  const sync: ProgressSync = {
    send,
    answer,
    leave,
    isAsked: () => isAsked(readGuest(storage)),
    subscribe(listener) {
      if (!listeners.size) window.addEventListener('storage', onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
      };
    },
  };
  try {
    guest();
  } catch {
    // Storage is full, so progress lasts until the page is closed.
    const nothing = () => Promise.resolve();
    return { ...sync, send: nothing, answer: nothing, leave: () => Promise.resolve('failed') };
  }
  document.addEventListener('visibilitychange', () => {
    const isShown = document.visibilityState === 'visible';
    if (isShown && Date.now() - askedAt < LOOK_AGAIN_AFTER) return;
    if (isShown) isStale = true;
    void send();
  });
  void send();
  return sync;
}
