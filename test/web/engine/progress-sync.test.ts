import { answered, course } from '@test/helpers/engine';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { LessonResult } from '@/app/services';
import { GUEST_KEY, isAsked, readGuest } from '@/engine/guest';
import { ASIDE, createOutbox, type ProgressEvent } from '@/engine/outbox';
import { blankProgress, dayOf } from '@/engine/progress';
import type { SentProgress, Snapshot } from '@/engine/progress-sent';
import { createProgressStore, PROGRESS_KEY } from '@/engine/progress-store';
import { canSync, type ProgressServer, startSync } from '@/engine/progress-sync';

const NOW = new Date(2026, 11, 29, 18, 30).getTime();
const TODAY = dayOf(NOW);
const lesson = (lessonId = 'raides-1'): LessonResult => ({
  lessonId,
  kind: 'new',
  answers: [],
  mistakes: 0,
  seconds: 1,
  play: null,
});

type Saved = { snapshot: Snapshot; ids: Set<string>; isAccount?: boolean };

const received = ({ partsDone, goldAt, ...progress }: SentProgress) => {
  return { ...progress, partsDone: partsDone ?? {}, goldAt: goldAt ?? {} };
};

/** Keeps learners as the API does, but only counts lessons and settings. A closed one is out of reach. */
function fakeServer() {
  /** By their guest key. Accounts are here by their name. */
  const guests = new Map<string, Saved>();
  /** The account that each ended key joined, or null. */
  const ended = new Map<string, Saved | null>();
  const log: string[] = [];
  let cookie: string | null = null;
  const blank = (): Snapshot => ({
    learner: crypto.randomUUID(),
    revision: 0,
    hearts: 5,
    nextHeartAt: null,
    lessonsDone: {},
    partsDone: {},
    goldAt: {},
    xpByDay: {},
    items: {},
    settings: { dailyGoal: 20, soundEffects: true, haptics: true, start: null },
  });
  const current = () => {
    const guest = guests.get(cookie ?? '');
    if (!guest) throw new Error('401');
    return guest;
  };
  const reached = (what: string) => {
    log.push(what);
    if (state.isClosed) throw new Error('No connection');
  };

  const server: ProgressServer = {
    async read() {
      reached('read');
      return guests.get(cookie ?? '')?.snapshot ?? null;
    },
    async identify(key) {
      reached('identify');
      if (guests.get(cookie ?? '')?.isAccount) return 'someone-else';
      if (ended.has(key)) return ended.get(key) ? 'ended' : 'gone';
      if (!guests.has(key)) guests.set(key, { snapshot: blank(), ids: new Set() });
      cookie = key;
      return current().snapshot;
    },
    async import({ id, progress, learner }) {
      reached('import');
      const guest = current();
      if (learner !== guest.snapshot.learner) return 'refused';
      if (guest.ids.has(id)) return guest.snapshot;
      if (guest.ids.size) return 'refused';
      guest.ids.add(id);
      guest.snapshot = { ...received(progress), learner: guest.snapshot.learner, revision: 1 };
      return guest.snapshot;
    },
    async send(events, learner) {
      reached(`send ${events.length}`);
      expect(events.filter((event) => 'by' in event)).toEqual([]); // Only for the browser.
      const guest = current();
      if (learner !== guest.snapshot.learner) throw new Error('409');
      if (events.length > 200 || events.some(({ id }) => id === state.refusedId)) return 'refused';
      for (const event of events) {
        if (guest.ids.has(event.id)) continue;
        guest.ids.add(event.id);
        const { snapshot } = guest;
        if (event.kind === 'settings') guest.snapshot = { ...snapshot, settings: event.settings };
        if (event.kind === 'lesson') {
          const times = (snapshot.lessonsDone[event.lessonId] ?? 0) + 1;
          const xp = (snapshot.xpByDay[event.day] ?? 0) + 15;
          guest.snapshot = {
            ...snapshot,
            lessonsDone: { ...snapshot.lessonsDone, [event.lessonId]: times },
            xpByDay: { ...snapshot.xpByDay, [event.day]: xp },
          };
        }
        guest.snapshot = { ...guest.snapshot, revision: snapshot.revision + 1 };
      }
      return guest.snapshot;
    },
    async join(key, account, { add, hasUnsent, import: sent }) {
      reached(`join ${add}`);
      const to = current();
      if (!to.isAccount) return 'no-account';
      if (account !== to.snapshot.learner) throw new Error('409');
      if (ended.has(key)) return ended.get(key) === to ? 'joined' : 'left-out';
      const guest = guests.get(key) ?? { snapshot: blank(), ids: new Set(), isAccount: false };
      if (add && sent && !guest.ids.size) guest.snapshot = { ...guest.snapshot, ...received(sent.progress) };
      const { lessonsDone, xpByDay } = guest.snapshot;
      if (add === undefined && (hasUnsent || Object.keys(lessonsDone).length)) return 'ask';
      guests.delete(key);
      ended.set(key, add === false ? null : to);
      if (add === false) return 'left-out';
      const { snapshot } = to;
      to.snapshot = {
        ...snapshot,
        revision: snapshot.revision + 1,
        lessonsDone: { ...lessonsDone, ...snapshot.lessonsDone },
        xpByDay: { ...xpByDay, ...snapshot.xpByDay },
      };
      return 'joined';
    },
    async signOut(learner) {
      reached('sign out');
      if (cookie !== null && current().snapshot.learner !== learner) return 'gone';
      cookie = null;
      return 'done';
    },
    async deleteAccount(learner) {
      reached('delete');
      if (cookie === null || current().snapshot.learner !== learner) return 'gone';
      if (state.isSignInOld) return 'sign-in-again';
      guests.delete(cookie);
      cookie = null;
      return 'done';
    },
  };
  const state = {
    server,
    guests,
    log,
    isClosed: false,
    isSignInOld: false,
    refusedId: '',
    loseCookie: () => {
      cookie = null;
    },
    saved: () => current().snapshot,
    /** What the way through Google does. Someone new keeps what the guest of this browser had. */
    signIn(name: string) {
      const guest = guests.get(cookie ?? '');
      if (!guests.has(name) && guest && !guest.isAccount) {
        const account = { ...guest, isAccount: true };
        ended.set(cookie ?? '', account);
        guests.delete(cookie ?? '');
        guests.set(name, account);
      } else if (!guests.has(name)) guests.set(name, { snapshot: blank(), ids: new Set(), isAccount: true });
      cookie = name;
    },
    /** From another device. */
    change(name: string, snapshot: Partial<Snapshot>) {
      const saved = guests.get(name);
      if (saved) saved.snapshot = { ...saved.snapshot, revision: saved.snapshot.revision + 7, ...snapshot };
    },
    erase(name: string) {
      guests.delete(name);
      for (const key of ended.keys()) ended.set(key, null);
    },
    keys: () => [...guests.keys()],
  };
  return state;
}

/** The guest joins, or is left out, but nobody hears of it. */
function loseNextAnswer() {
  const { join } = online.server;
  vi.spyOn(online.server, 'join').mockImplementationOnce(async (...sent) => {
    await join(...sent);
    throw new Error('Connection lost');
  });
}

/** A tab with the app in it. */
function open(server: ProgressServer) {
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, outbox });
  const started = startSync({ store, outbox, aside: createOutbox(localStorage, ASIDE), server });
  if (!started) throw new Error('Storage is full');
  const { send: sync, ...rest } = started;
  return {
    store,
    outbox,
    sync,
    ...rest,
    now: () => store.getSnapshot(),
    progress: () => store.getSnapshot().progress,
  };
}

/** The browser's locks, which jsdom doesn't have. */
function fakeLocks() {
  let last: Promise<unknown> = Promise.resolve();
  return {
    request: (_: string, work: () => Promise<void>) => {
      last = last.then(work, work);
      return last;
    },
  };
}

let online: ReturnType<typeof fakeServer>;
let closeTabs: AbortController;
beforeEach(() => {
  closeTabs = new AbortController();
  const listen = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((type, listener) =>
    listen(type, listener, { signal: closeTabs.signal }),
  );
  vi.stubGlobal('navigator', { onLine: true, locks: fakeLocks() });
  localStorage.clear();
  vi.useFakeTimers({ now: NOW });
  online = fakeServer();
});
afterEach(() => {
  closeTabs.abort();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('opening the app creates nobody, and the first lesson does', async () => {
  const { sync, now, progress, outbox } = open(online.server);
  await sync();
  expect(online.guests.size).toBe(0);

  now().finishLesson(lesson());
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1 });
  expect(outbox.isEmpty()).toBe(true);
  expect(progress().revision).toBe(1);
  expect(now().xpToday).toBe(15);
});

test('what could not be sent goes first the next time, in order', async () => {
  online.isClosed = true;
  const { sync, now, outbox } = open(online.server);
  now().begin({ reason: 'family', level: 1, dailyGoal: 30 });
  now().recordPlacementAnswer(answered('w-suo', true));
  now().recordAnswer(answered('w-kate', false), 'new');
  now().recordAnswer(answered('w-kate', true, true), 'new');
  now().finishLesson(lesson());
  await sync();
  expect(outbox.isEmpty()).toBe(false);

  online.isClosed = false;
  const send = vi.spyOn(online.server, 'send');
  await open(online.server).sync();
  const sent = send.mock.calls.flatMap(([events]) => events);
  expect(sent.map(({ kind }) => kind)).toEqual(['settings', 'placement', 'answer', 'answer', 'lesson']);
  expect(sent[1]).toMatchObject({ itemId: 'w-suo', isRight: true, exercise: 'typing', given: 'right' });
  expect(sent[2]).toMatchObject({
    itemId: 'w-kate',
    isRight: false,
    isPractice: false,
    isRepeat: false,
    exercise: 'typing',
    given: 'wrong',
  });
  expect(sent[4]).toMatchObject({ lessonId: 'raides-1', mistakes: 0, day: TODAY });
  expect(outbox.isEmpty()).toBe(true);
});

test('a browser that has forgotten everything gets it back through its cookie', async () => {
  const before = open(online.server);
  before.now().begin({ reason: 'family', level: 2, dailyGoal: 50 });
  before.now().finishLesson(lesson());
  await before.sync();

  localStorage.clear();
  const after = open(online.server);
  await after.sync();
  expect(after.progress()).toMatchObject({
    lessonsDone: { 'raides-1': 1 },
    dailyGoal: 50,
    start: { reason: 'family', level: 2 },
  });
  after.now().finishLesson(lesson('raides-2'));
  await after.sync();
  expect(online.guests.size).toBe(1);
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
});

test('a browser without its cookie is the same guest', async () => {
  const { sync, now } = open(online.server);
  now().finishLesson(lesson());
  await sync();
  online.loseCookie();
  now().finishLesson(lesson());
  await sync(); // Finds out that the cookie is gone.
  await sync();
  expect(online.guests.size).toBe(1);
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 2 });
});

test('a guest whom the server has lost keeps what the browser has', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();

  const { sync, now, progress, outbox } = open(online.server);
  now().finishLesson(lesson());
  await sync();
  expect(outbox.isEmpty()).toBe(true);
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 3 });
  expect(progress()).toMatchObject({ lessonsDone: { 'raides-1': 3 }, revision: online.saved().revision });
});

test('answers of the placement test are not in an import, so they are sent after it', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();

  const { sync, now, outbox } = open(online.server);
  now().recordPlacementAnswer(answered('w-kate', true));
  now().finishLesson(lesson('raides-2'));
  const send = vi.spyOn(online.server, 'send');
  await sync();
  expect(send.mock.calls.flatMap(([events]) => events.map(({ kind }) => kind))).toEqual(['placement']);
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
  expect(outbox.isEmpty()).toBe(true);
});

test('a guest who was made again gets their progress back, also when the answer got lost', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();
  online.loseCookie();

  const { sync, progress } = open(online.server);
  const identify = online.server.identify;
  vi.spyOn(online.server, 'identify').mockImplementationOnce(async (key) => {
    await identify(key);
    throw new Error('Connection lost');
  });
  await sync();
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1 });
  expect(progress()).toMatchObject({ lessonsDone: { 'raides-1': 1 }, revision: 1 });
});

test('making a guest again loses nothing that another tab has just done', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();
  online.loseCookie();

  const { sync, progress, outbox } = open(online.server);
  const other = createProgressStore({ course, outbox: createOutbox(localStorage) });
  const identify = online.server.identify;
  vi.spyOn(online.server, 'identify').mockImplementationOnce(async (key) => {
    other.getSnapshot().finishLesson(lesson('raides-2')); // The first tab hasn't noticed this one.
    return identify(key);
  });
  const importing = online.server.import;
  vi.spyOn(online.server, 'import').mockImplementationOnce(async (sent) => {
    other.getSnapshot().finishLesson(lesson('labas-1'));
    return importing(sent);
  });
  await sync();
  const all = { 'raides-1': 1, 'raides-2': 1, 'labas-1': 1 };
  expect(online.saved().lessonsDone).toEqual(all);
  expect(progress().lessonsDone).toEqual(all);
  expect(outbox.isEmpty()).toBe(true);
});

test('events stay until the server has the import they are in', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();

  const { sync, now, outbox } = open(online.server);
  now().finishLesson(lesson('raides-2'));
  // Another tab was faster, and the server already has its import.
  vi.spyOn(online.server, 'import').mockResolvedValueOnce('refused');
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-2': 1 });
  expect(outbox.isEmpty()).toBe(true);
});

test('an event that another tab is still saving is not in the import, and stays', async () => {
  const first = open(online.server);
  first.now().finishLesson(lesson());
  await first.sync();
  online.guests.clear();
  online.loseCookie();

  const { sync, outbox } = open(online.server);
  // The event is there, and the progress that goes with it isn't yet.
  const event: ProgressEvent = {
    kind: 'lesson',
    id: crypto.randomUUID(),
    at: new Date(NOW).toISOString(),
    lessonId: 'raides-2',
    isPractice: false,
    mistakes: 0,
    day: TODAY,
    isHard: false,
  };
  outbox.add(event, NOW + 1000, null);
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
});

describe('signing in', () => {
  const settings = { dailyGoal: 50, soundEffects: false, haptics: true, start: null };

  /** Ona's account has a lesson from another device. This browser has one as a guest. */
  async function comeBack() {
    online.signIn('ona');
    online.change('ona', { lessonsDone: { 'labas-1': 3 }, settings });
    online.loseCookie();
    const guest = open(online.server);
    guest.now().begin({ reason: 'work', level: 1, dailyGoal: 10 });
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.signIn('ona');
    return guest;
  }

  test('someone new keeps what they have done, and nothing is asked', async () => {
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.signIn('ona');

    const { sync, now, progress } = open(online.server);
    await sync();
    now().finishLesson(lesson());
    await sync();
    expect(progress().lessonsDone).toEqual({ 'raides-1': 2 });
    expect(online.keys()).toEqual(['ona']);
    expect(online.log.filter((what) => what.startsWith('join'))).toEqual([]);
  });

  test('a browser without progress shows the account, without a question', async () => {
    online.signIn('ona');
    online.change('ona', { lessonsDone: { 'labas-1': 3 }, settings });
    online.loseCookie();
    const guest = open(online.server);
    guest.now().begin({ reason: 'work', level: 1, dailyGoal: 10 });
    await guest.sync();
    online.signIn('ona');
    // Also when the answers of the first visit are still on their way.
    guest.now().setDailyGoal(20);

    const { sync, progress } = open(online.server);
    await sync();
    expect(progress()).toMatchObject({ lessonsDone: { 'labas-1': 3 }, dailyGoal: 50, soundEffects: false });
    expect(online.saved().settings).toEqual(settings);
    expect(isAsked(readGuest(localStorage))).toBe(false);
    expect(online.keys()).toEqual(['ona']);
  });

  test('a guest with progress waits for an answer, and the account goes on meanwhile', async () => {
    await comeBack();
    const { sync, now, progress } = open(online.server);
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    expect(progress()).toMatchObject({ lessonsDone: { 'labas-1': 3 }, dailyGoal: 50 });
    now().finishLesson(lesson('labas-2'));
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3, 'labas-2': 1 });

    // "Not now" asks again the next time, without another request.
    online.log.length = 0;
    await open(online.server).sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    expect(online.log).toEqual(['read']);
  });

  test.each([
    [true, { 'labas-1': 3, 'raides-1': 1, 'raides-2': 1 }],
    [false, { 'labas-1': 3 }],
  ])('answering %s settles it, also what another tab has just done as a guest', async (add, expected) => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    other.now().setDailyGoal(10);
    const { sync, answer, progress, outbox } = open(online.server);
    await sync();
    expect(progress().lessonsDone).toEqual({ 'labas-1': 3 });

    await answer(add);
    expect(progress()).toMatchObject({ lessonsDone: expected, dailyGoal: 50 });
    expect(online.saved()).toMatchObject({ lessonsDone: expected, settings });
    expect(outbox.isEmpty()).toBe(true);
    expect(Object.keys(localStorage).filter((name) => name.startsWith(ASIDE))).toEqual([]);
    expect(online.keys()).toEqual(['ona']);
  });

  test.each([true, false])('an answer (%s) that got lost is sent again', async (add) => {
    await comeBack();
    const { sync, answer } = open(online.server);
    await sync();
    const join = online.server.join;
    vi.spyOn(online.server, 'join').mockImplementationOnce(async (...sent) => {
      await join(...sent);
      throw new Error('Connection lost');
    });
    await answer(add);
    expect(isAsked(readGuest(localStorage))).toBe(false);

    const later = open(online.server);
    await later.sync();
    const all = add ? { 'labas-1': 3, 'raides-1': 1 } : { 'labas-1': 3 };
    expect(later.progress().lessonsDone).toEqual(all);
    expect(online.keys()).toEqual(['ona']);
  });

  test('another tab that goes on as a guest neither sends its events to the account nor loses them', async () => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    await other.sync(); // Finds out that it's someone else's cookie.
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3 });
    await other.sync();
    expect(other.progress().lessonsDone).toEqual({ 'labas-1': 3 });
    await other.answer(true);
    expect(other.progress().lessonsDone).toEqual({ 'labas-1': 3, 'raides-1': 1, 'raides-2': 1 });
  });

  test('what another tab does as a guest while the account arrives waits for the answer too', async () => {
    const other = await comeBack();
    const setItem = Storage.prototype.setItem;
    let isDone = false;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, name, value) {
      setItem.call(this, name, value);
      if (isDone || name !== GUEST_KEY || !isAsked(JSON.parse(value))) return;
      isDone = true;
      other.now().finishLesson(lesson('raides-2'));
    });
    const { sync, answer, progress } = open(online.server);
    await sync();
    expect(isDone).toBe(true);
    expect(progress().lessonsDone).toEqual({ 'labas-1': 3 });
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3 });
    await answer(true);
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3, 'raides-1': 1, 'raides-2': 1 });
  });

  test.each([
    [true, { 'raides-1': 1 }],
    [false, {}],
  ])('a lesson from while an empty guest joins is asked about too, and %s counts', async (add, expected) => {
    online.signIn('ona');
    online.loseCookie();
    const guest = open(online.server);
    guest.now().begin({ reason: 'work', level: 1, dailyGoal: 10 });
    await guest.sync();
    online.signIn('ona');
    const join = online.server.join;
    vi.spyOn(online.server, 'join').mockImplementationOnce(async (...sent) => {
      const outcome = await join(...sent);
      guest.now().finishLesson(lesson());
      return outcome;
    });
    const { sync, answer, progress, outbox } = open(online.server);
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    expect(online.saved().lessonsDone).toEqual({});
    await answer(add);
    expect(online.saved().lessonsDone).toEqual(expected);
    expect(progress().lessonsDone).toEqual(expected);
    expect(outbox.isEmpty()).toBe(true);
  });

  test.each([
    ['nobody answered', undefined],
    ['the answer got lost', true],
  ])('a lesson that no account got stays when the sign-in ends and %s', async (_, add) => {
    online.signIn('ona');
    online.loseCookie();
    const guest = open(online.server);
    guest.now().begin({ reason: 'work', level: 1, dailyGoal: 10 });
    await guest.sync();
    online.signIn('ona');
    const join = online.server.join;
    vi.spyOn(online.server, 'join').mockImplementation(async (...sent) => {
      const outcome = await join(...sent);
      if (sent[2].add) throw new Error('No connection');
      guest.now().finishLesson(lesson());
      return outcome;
    });
    const { sync, answer } = open(online.server);
    await sync();
    if (add) await answer(add);
    online.loseCookie();

    const later = open(online.server);
    await later.sync();
    expect(later.progress().lessonsDone).toEqual({ 'raides-1': 1 });
    expect(later.outbox.isEmpty()).toBe(true);
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1 });
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({});
  });

  test('a sign-in while an event is refused shows nobody else’s progress to the guest', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    online.signIn('ona');
    online.change('ona', { lessonsDone: { 'labas-1': 3 } });
    online.loseCookie();
    const { sync, now, progress, outbox } = open(online.server);
    now().finishLesson(lesson());
    online.refusedId = [...outbox.oldest(1).values()][0]?.id ?? '';
    const read = online.server.read;
    const send = online.server.send;
    vi.spyOn(online.server, 'send').mockImplementationOnce(async (...sent) => {
      const outcome = await send(...sent);
      vi.spyOn(online.server, 'read').mockImplementationOnce(() => {
        online.signIn('ona');
        return read();
      });
      return outcome;
    });
    await sync();
    expect(progress().lessonsDone).toEqual({ 'raides-1': 1 });
    now().finishLesson(lesson('raides-2'));
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3 });
  });

  test('what waits does not grow when it moves', async () => {
    const event: ProgressEvent = {
      kind: 'placement',
      id: 'a',
      at: '',
      itemId: 'w-kate',
      isRight: true,
      exercise: 'typing',
    };
    const [outbox, aside] = [createOutbox(localStorage), createOutbox(localStorage, ASIDE)];
    // As it was saved before there were accounts.
    localStorage.setItem('gandrius-event-000000000000001-a', JSON.stringify(event));
    outbox.sort(() => aside);
    expect(localStorage.getItem('gandrius-aside-000000000000001-a')).toBe(JSON.stringify(event));
  });

  test('a lesson that the server never got is not added without asking', async () => {
    online.signIn('ona');
    online.loseCookie();
    const guest = open(online.server);
    guest.now().begin({ reason: 'work', level: 1, dailyGoal: 10 });
    await guest.sync();
    online.isClosed = true;
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');

    const { sync, answer, progress } = open(online.server);
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    expect(progress().lessonsDone).toEqual({});
    expect(online.saved().lessonsDone).toEqual({});
    await answer(true);
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1 });
  });

  test('a lesson that another tab saves just before sending waits for the answer, too', async () => {
    const guest = await comeBack();
    const { sync, now, answer, outbox } = open(online.server);
    await sync();
    now().finishLesson(lesson('labas-2'));
    const oldest = outbox.oldest;
    vi.spyOn(outbox, 'oldest').mockImplementationOnce((...most) => {
      guest.now().finishLesson(lesson('raides-2'));
      return oldest(...most);
    });
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3, 'labas-2': 1 });
    await answer(true);
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3, 'labas-2': 1, 'raides-1': 1, 'raides-2': 1 });
  });

  test('a guest that the server never knew can be left out', async () => {
    online.isClosed = true;
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');

    const { sync, answer, progress, outbox } = open(online.server);
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    await answer(false);
    expect(online.saved().lessonsDone).toEqual({});
    expect(progress().lessonsDone).toEqual({});
    expect(outbox.isEmpty()).toBe(true);
  });

  test('a sign-in while the browser asks who it is loses nothing', async () => {
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    guest.now().finishLesson(lesson('raides-2'));
    const { sync, progress } = open(online.server);
    vi.spyOn(online.server, 'read').mockImplementationOnce(async () => {
      online.signIn('ona');
      return null; // What it was before.
    });
    await sync();
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
    expect(progress().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
  });

  test('when storage is nearly full, what waits for the answer is still there after a refresh', async () => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    const setItem = Storage.prototype.setItem;
    const count = () => Object.keys(localStorage).filter((name) => /-(event|aside)-/.test(name)).length;
    const room = count();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, name, value) {
      if (/-(event|aside)-/.test(name) && count() >= room) throw new DOMException('', 'QuotaExceededError');
      setItem.call(this, name, value);
    });
    await open(online.server).sync();
    expect(Object.keys(localStorage).filter((name) => name.startsWith(ASIDE))).toHaveLength(room);
  });

  test('someone else who signs in while a guest joins gets nothing of theirs', async () => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    const { sync, answer, progress } = open(online.server);
    await sync();
    const join = online.server.join;
    vi.spyOn(online.server, 'join').mockImplementationOnce(async (...sent) => {
      const outcome = await join(...sent);
      online.signIn('jonas');
      return outcome;
    });
    await answer(true);
    expect(online.guests.get('jonas')?.snapshot.lessonsDone).toEqual({});
    expect(progress().lessonsDone).toEqual({});
  });

  test.each([undefined, false])('nor do they see the account before, after the answer %s', async (add) => {
    await comeBack();
    const { sync, answer, progress } = open(online.server);
    const { join } = online.server;
    const joinAndSwitch = async (...sent: Parameters<typeof join>) => {
      const outcome = await join(...sent);
      online.signIn('jonas');
      return outcome;
    };
    if (add !== undefined) await sync();
    vi.spyOn(online.server, 'join').mockImplementationOnce(joinAndSwitch);
    await (add === undefined ? sync() : answer(add));
    expect(progress().learner).toBe(online.saved().learner);
    expect(progress().lessonsDone).toEqual({});
  });

  test('a tab that has missed two sign-ins gives nobody what someone else did', async () => {
    online.signIn('ona');
    const first = open(online.server);
    await first.sync();
    online.signIn('jonas');
    const second = open(online.server);
    await second.sync();
    second.now().finishLesson(lesson());
    online.signIn('ona');
    await first.sync();
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({});
    expect(first.progress().lessonsDone).toEqual({});
  });

  test('an answer given while events are on their way counts right after', async () => {
    await comeBack();
    const { sync, answer, now } = open(online.server);
    await sync();
    const [send, senders] = [online.server.send, [] as unknown[]];
    vi.spyOn(online.server, 'send').mockImplementation(async (events, learner) => {
      if (!senders.length) void answer(true);
      senders.push(learner);
      return send(events, learner);
    });
    now().finishLesson(lesson('labas-2'));
    now().finishLesson(lesson('labas-3'));
    await sync();
    expect(new Set(senders)).toEqual(new Set([online.saved().learner]));
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3, 'labas-2': 1, 'labas-3': 1, 'raides-1': 1 });
  });

  test('an erased learner leaves nothing in the browser, and what was not sent makes nobody new', async () => {
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.signIn('ona');
    const { sync, now, progress, outbox } = open(online.server);
    await sync();
    now().finishLesson(lesson());
    online.erase('ona');
    await sync();
    await sync();
    expect(progress()).toMatchObject({ lessonsDone: {}, xpByDay: {}, learner: null });
    expect(outbox.isEmpty()).toBe(true);
    expect(online.guests.size).toBe(0);
  });

  test('erasing an account also ends what its guest still had to send', async () => {
    const guest = await comeBack();
    const { sync, answer } = open(online.server);
    await sync();
    guest.now().finishLesson(lesson('raides-2'));
    loseNextAnswer();
    await answer(true);
    online.erase('ona');

    const { sync: later, outbox } = open(online.server);
    await later();
    expect(online.guests.size).toBe(0);
    expect(outbox.isEmpty()).toBe(true);
  });

  test('an answer that can’t be saved is still asked for', async () => {
    await comeBack();
    const { sync, answer, progress } = open(online.server);
    await sync();
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    await expect(answer(true)).rejects.toThrow('Full');
    full.mockRestore();
    expect(isAsked(readGuest(localStorage))).toBe(true);
    await answer(true);
    expect(progress().lessonsDone).toEqual({ 'labas-1': 3, 'raides-1': 1 });
  });

  test('a no is final, also when nobody heard of it', async () => {
    online.signIn('ona');
    online.loseCookie();
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ ...blankProgress(), lessonsDone: { 'raides-1': 4 }, updatedAt: NOW - 9 }),
    );
    online.isClosed = true;
    const guest = open(online.server);
    guest.now().finishLesson(lesson('raides-2'));
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');
    const { sync, answer } = open(online.server);
    await sync();
    loseNextAnswer();
    await answer(false);
    online.loseCookie();

    const later = open(online.server);
    await later.sync();
    expect(later.progress().lessonsDone).toEqual({});
    expect(online.keys()).toEqual(['ona']);
    later.now().finishLesson(lesson('labas-2'));
    await later.sync();
    expect(online.saved().lessonsDone).toEqual({ 'labas-2': 1 });
  });

  test('a tab that has just asked who is here undoes no sign-in in another tab', async () => {
    online.signIn('ona');
    online.loseCookie();
    const { sync, now } = open(online.server);
    now().finishLesson(lesson());
    vi.spyOn(online.server, 'read').mockImplementationOnce(async () => {
      online.signIn('ona');
      return null;
    });
    await sync();
    expect(online.saved()).toBe(online.guests.get('ona')?.snapshot);
    expect(online.keys()).toEqual(['ona']);
  });

  test('when the sign-in has ended, the account’s progress does not become a guest’s', async () => {
    await comeBack();
    const { sync, answer, now } = open(online.server);
    await sync();
    await answer(true);
    online.loseCookie();
    const later = open(online.server);
    await later.sync();
    expect(later.progress().lessonsDone).toEqual({});
    expect(online.keys()).toEqual(['ona']);

    now().finishLesson(lesson('labas-2'));
    await sync();
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'labas-2': 1 });
    expect(online.guests.size).toBe(2);
  });

  test('a guest who never joined is back when the sign-in has ended', async () => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    await open(online.server).sync();
    online.loseCookie();

    const { sync, progress } = open(online.server);
    await sync();
    expect(progress().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({ 'labas-1': 3 });
  });

  test('signing out before answering brings the guest back', async () => {
    const other = await comeBack();
    other.now().finishLesson(lesson('raides-2'));
    const { sync, leave, progress } = open(online.server);
    await sync();
    expect(await leave({ learner: online.saved().learner })).toBe('done');
    expect(progress().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
    expect(isAsked(readGuest(localStorage))).toBe(false);
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({ 'labas-1': 3 });
  });

  test('every tab hears when there is a question, and when it has its answer', async () => {
    await comeBack();
    const tab = open(online.server);
    const heard: boolean[] = [];
    const stop = tab.subscribe(() => heard.push(tab.isAsked()));
    await tab.sync();
    expect(heard.at(-1)).toBe(true);
    await tab.answer(true);
    expect(heard.at(-1)).toBe(false);

    const times = heard.length;
    window.dispatchEvent(new StorageEvent('storage', { key: GUEST_KEY }));
    expect(heard).toHaveLength(times + 1);
    stop();
    window.dispatchEvent(new StorageEvent('storage', { key: GUEST_KEY }));
    expect(heard).toHaveLength(times + 1);
  });

  test('someone else’s account gets nothing of the one before', async () => {
    await comeBack();
    const first = open(online.server);
    await first.sync();
    await first.answer(true);
    online.isClosed = true;
    first.now().finishLesson(lesson('labas-2'));
    await first.sync();
    online.isClosed = false;
    online.signIn('jonas');

    const { sync, progress, outbox } = open(online.server);
    await sync();
    expect(progress().lessonsDone).toEqual({});
    expect(online.saved().lessonsDone).toEqual({});
    expect(outbox.isEmpty()).toBe(true);
  });
});

describe('leaving', () => {
  test.each([true, false])(
    'a sign-in at the last moment is left alone (deleting: %s)',
    async (isDeleting) => {
      const tab = await signedIn();
      const send = online.server.send;
      vi.spyOn(online.server, 'send').mockImplementationOnce(async (...sent) => {
        const saved = await send(...sent);
        online.signIn('jonas');
        return saved;
      });
      expect(await tab.leave({ learner: tab.ona, isDeleting })).toBe('gone');
      expect(online.keys()).toEqual(['ona', 'jonas']);
      expect(tab.progress().learner).toBe(online.saved().learner);
    },
  );

  /** Ona has signed in here, and has a lesson that isn't sent. */
  async function signedIn() {
    online.signIn('ona');
    const tab = open(online.server);
    await tab.sync();
    tab.now().finishLesson(lesson());
    return { ...tab, ona: online.saved().learner, before: localStorage.getItem(GUEST_KEY) };
  }
  const isEmpty = ({ progress, outbox }: ReturnType<typeof open>) =>
    outbox.isEmpty() && !Object.keys(progress().lessonsDone).length && progress().learner === null;

  test('signing out sends what is waiting, and the browser starts from nothing', async () => {
    const tab = await signedIn();
    expect(await tab.leave({ learner: tab.ona })).toBe('done');
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({ 'raides-1': 1 });
    expect(isEmpty(tab)).toBe(true);
    expect(localStorage.getItem(GUEST_KEY)).not.toBe(tab.before);
    await open(online.server).sync();
    expect(online.keys()).toEqual(['ona']);
  });

  test('what can’t be sent is only lost when the learner says so', async () => {
    const tab = await signedIn();
    vi.spyOn(online.server, 'send').mockRejectedValue(new Error('500'));
    expect(await tab.leave({ learner: tab.ona })).toBe('unsent');
    expect(tab.progress().lessonsDone).toEqual({ 'raides-1': 1 });
    expect(online.log).not.toContain('sign out');
    expect(await tab.leave({ learner: tab.ona, isForced: true })).toBe('done');
    expect(isEmpty(tab)).toBe(true);
  });

  test('that includes a guest’s progress, when nobody knows if they have joined', async () => {
    online.signIn('ona');
    online.change('ona', { lessonsDone: { 'labas-1': 3 } });
    online.loseCookie();
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.isClosed = true;
    guest.now().finishLesson(lesson('raides-2'));
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');
    const tab = open(online.server);
    await tab.sync();

    const join = online.server.join;
    vi.spyOn(online.server, 'join').mockImplementation(async (...sent) => {
      await join(...sent);
      throw new Error('Connection lost');
    });
    await tab.answer(true);
    const ona = online.saved().learner;
    expect(await tab.leave({ learner: ona })).toBe('unsent');
    vi.mocked(online.server.join).mockImplementation(join);
    expect(await tab.leave({ learner: ona })).toBe('done');
    const all = { 'labas-1': 3, 'raides-1': 1, 'raides-2': 1 };
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual(all);
  });

  test('without a connection, nothing changes', async () => {
    const tab = await signedIn();
    await tab.sync();
    online.isClosed = true;
    expect(await tab.leave({ learner: tab.ona })).toBe('failed');
    vi.stubGlobal('navigator', { onLine: false, locks: navigator.locks });
    online.log.length = 0;
    expect(await tab.leave({ learner: tab.ona, isForced: true })).toBe('failed');
    expect(online.log).toEqual([]);
    expect(tab.progress().lessonsDone).toEqual({ 'raides-1': 1 });
  });

  test('deleting needs a recent sign-in, and then empties the browser too', async () => {
    const tab = await signedIn();
    online.isSignInOld = true;
    expect(await tab.leave({ learner: tab.ona, isDeleting: true })).toBe('sign-in-again');
    expect(tab.progress().lessonsDone).toEqual({ 'raides-1': 1 });
    online.isSignInOld = false;
    expect(await tab.leave({ learner: tab.ona, isDeleting: true })).toBe('done');
    expect(isEmpty(tab)).toBe(true);
    expect(online.keys()).toEqual([]);
  });

  test('someone else who has signed in meanwhile stays, with their account', async () => {
    const tab = await signedIn();
    online.signIn('jonas');
    expect(await tab.leave({ learner: tab.ona, isDeleting: true })).toBe('gone');
    expect(online.keys()).toEqual(['ona', 'jonas']);
    expect(tab.progress().learner).toBe(online.saved().learner);
  });
});

test('coming back after a while shows what another device has done', async () => {
  const { sync, now, progress } = open(online.server);
  now().finishLesson(lesson());
  await sync();
  const [key = ''] = online.keys();
  online.change(key, { lessonsDone: { 'raides-1': 1, 'raides-2': 1 } });
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  const comeBack = () => document.dispatchEvent(new Event('visibilitychange'));

  online.log.length = 0;
  comeBack();
  await sync();
  expect(online.log).toEqual([]);

  vi.setSystemTime(NOW + 6 * 60_000);
  comeBack();
  await sync();
  expect(progress().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
});

describe('progress from before the server kept it', () => {
  const old = {
    ...blankProgress(),
    lessonsDone: { 'raides-1': 4 },
    xpByDay: { [TODAY]: 40 },
    updatedAt: NOW - 9,
  };
  beforeEach(() => localStorage.setItem(PROGRESS_KEY, JSON.stringify(old)));

  test('goes before the events that came after it', async () => {
    online.isClosed = true;
    const { sync, now } = open(online.server);
    now().finishLesson(lesson());
    await sync();
    expect(now().progress.lessonsDone).toEqual({ 'raides-1': 5 });
    online.isClosed = false;
    online.log.length = 0;
    const later = open(online.server);
    await later.sync();
    expect(online.log.slice(0, 4)).toEqual(['read', 'identify', 'import', 'send 1']);
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(later.progress().lessonsDone).toEqual({ 'raides-1': 5 });
  });

  test('reaches a new account, also when it had not arrived before the sign-in', async () => {
    vi.spyOn(online.server, 'import').mockRejectedValueOnce(new Error('Connection lost'));
    online.isClosed = true;
    const guest = open(online.server);
    guest.now().finishLesson(lesson());
    await guest.sync();
    online.isClosed = false;
    await guest.sync();
    online.signIn('ona');

    const { sync, progress } = open(online.server);
    await sync();
    expect(isAsked(readGuest(localStorage))).toBe(false);
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(progress().lessonsDone).toEqual({ 'raides-1': 5 });
  });

  test('is not forgotten when there was no room to note it at first', async () => {
    const setItem = Storage.prototype.setItem;
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (key === GUEST_KEY) throw new DOMException('Full', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    const outbox = createOutbox(localStorage);
    const store = createProgressStore({ course, outbox });
    startSync({ store, outbox, aside: createOutbox(localStorage, ASIDE), server: online.server });
    store.getSnapshot().finishLesson(lesson());
    full.mockRestore();

    const { sync, progress, ...later } = open(online.server);
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(progress().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(later.outbox.isEmpty()).toBe(true);
  });

  test('counts once, also when the answer got lost', async () => {
    const importing = online.server.import;
    vi.spyOn(online.server, 'import').mockImplementationOnce(async (sent) => {
      await importing(sent);
      throw new Error('Connection lost');
    });
    const { sync, now } = open(online.server);
    now().finishLesson(lesson());
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 4 }); // No events before the import has worked.
    await open(online.server).sync();
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 5 });
  });

  test.each([true, false])('is added to an account only with a yes (%s)', async (add) => {
    online.isClosed = true;
    const guest = open(online.server);
    await guest.sync();
    guest.now().finishLesson(lesson('raides-2'));
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');
    online.change('ona', { lessonsDone: { 'labas-1': 3 } });

    const { sync, answer, progress } = open(online.server);
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'labas-1': 3 });
    vi.spyOn(online.server, 'join').mockImplementationOnce(async (...sent) => {
      await online.server.join(...sent);
      throw new Error('Connection lost');
    });
    await answer(add);
    await sync();
    const all = { 'labas-1': 3, 'raides-1': 4, 'raides-2': 1 };
    expect(online.saved().lessonsDone).toEqual(add ? all : { 'labas-1': 3 });
    expect(progress().lessonsDone).toEqual(online.saved().lessonsDone);
    expect(online.log).not.toContain('import');
    expect(readGuest(localStorage)).toMatchObject({ key: null, import: null });
  });

  test('does not come back when it went to an account, the answer got lost and the sign-in ended', async () => {
    online.isClosed = true;
    const guest = open(online.server);
    await guest.sync();
    guest.now().finishLesson(lesson('raides-2'));
    await guest.sync();
    online.isClosed = false;
    online.signIn('ona');
    const { sync, answer } = open(online.server);
    await sync();
    loseNextAnswer();
    await answer(true);
    online.loseCookie();

    await open(online.server).sync();
    expect(online.guests.get('ona')?.snapshot.lessonsDone).toEqual({ 'raides-1': 4 });
    expect(online.saved().lessonsDone).toEqual({ 'raides-2': 1 }); // No account got this.
    expect(online.log).not.toContain('import');
  });

  test('leaves out what the server would refuse', async () => {
    const damaged = {
      ...old,
      lessonsDone: { 'raides-1': 1.4, 'Not an id': 1 },
      partsDone: { 'raides-p1': 1.2, 'raides-2': 1000, 'Not an id': 1 },
      goldAt: { 'raides-1': 1.5, 'Not an id': 1 },
      xpByDay: { [TODAY]: 12.6, yesterday: 5, '2026-02-31': 5 },
      dailyGoal: 0.2,
      items: { 'w-kate': { strength: 2, dueAt: 1.5 }, 'w-suo': { strength: 1, dueAt: 1e300, knownAt: 2 } },
    };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(damaged));
    const send = vi.spyOn(online.server, 'import');
    await open(online.server).sync();
    expect(send.mock.calls[0]?.[0].progress).toEqual({
      hearts: 5,
      nextHeartAt: null,
      lessonsDone: { 'raides-1': 1 },
      partsDone: { 'raides-p1': 1, 'raides-2': 100 },
      goldAt: { 'raides-1': '1970-01-01T00:00:00.002Z' },
      xpByDay: { [TODAY]: 13 },
      items: {
        'w-kate': { strength: 2, dueAt: '1970-01-01T00:00:00.002Z' },
        'w-suo': {
          strength: 1,
          dueAt: '9999-12-31T00:00:00.000Z',
          knownAt: '1970-01-01T00:00:00.002Z',
        },
      },
      settings: { dailyGoal: 1, soundEffects: true, haptics: true, start: null },
    });
  });
});

test('more than 200 events go in batches', async () => {
  online.isClosed = true;
  const { sync, now, outbox } = open(online.server);
  await sync();
  for (let n = 0; n < 450; n++) now().recordAnswer(answered('w-kate', true), 'new');
  online.isClosed = false;
  await sync();
  expect(online.log.filter((what) => what.startsWith('send'))).toEqual(['send 200', 'send 200', 'send 50']);
  expect(outbox.isEmpty()).toBe(true);
});

test('long answers go in requests that the browser still sends when the page closes', async () => {
  online.isClosed = true;
  const { sync, now, outbox } = open(online.server);
  await sync();
  const long = { ...answered('w-kate', false), attempt: { exercise: 'typing', given: 'š'.repeat(200) } };
  for (let n = 0; n < 200; n++) now().recordAnswer(long, 'new');
  const ids = [...outbox.oldest(200).values()].map(({ id }) => id);
  online.isClosed = false;
  const send = vi.spyOn(online.server, 'send');
  await sync();
  const batches = send.mock.calls.map(([events]) => events);
  expect(batches.flat().map(({ id }) => id)).toEqual(ids);
  for (const events of batches)
    expect(new TextEncoder().encode(JSON.stringify({ events })).length).toBeLessThan(64 * 1024);
  expect(outbox.isEmpty()).toBe(true);
});

test('a refused event is dropped, and the others arrive', async () => {
  const complain = vi.spyOn(console, 'error').mockImplementation(() => {});
  online.isClosed = true;
  const { sync, now, outbox } = open(online.server);
  for (const id of ['raides-1', 'raides-2', 'labas-1']) now().finishLesson(lesson(id));
  const [, bad] = [...outbox.oldest(3).values()] as ProgressEvent[];
  online.refusedId = bad?.id ?? '';
  await sync();
  online.isClosed = false;
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'labas-1': 1 });
  expect(outbox.isEmpty()).toBe(true);
  expect(complain).toHaveBeenCalledOnce();
});

test.each([1, 2])('when the last of %i events is refused, the server is right', async (count) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { sync, now, progress, outbox } = open(online.server);
  now().finishLesson(lesson('raides-1'));
  await sync();

  online.isClosed = true;
  for (const id of ['raides-2', 'labas-1'].slice(-count)) now().finishLesson(lesson(id));
  await sync();
  online.refusedId = [...outbox.oldest(9).values()].at(-1)?.id ?? '';
  online.isClosed = false;
  await sync();
  expect(outbox.isEmpty()).toBe(true);
  expect(progress()).toMatchObject({
    lessonsDone: online.saved().lessonsDone,
    xpByDay: online.saved().xpByDay,
    revision: online.saved().revision,
  });
  expect(progress().lessonsDone).not.toHaveProperty('labas-1');
});

test('a clock that is put right counts a lesson for the same day everywhere', async () => {
  const { sync, now, outbox } = open(online.server);
  vi.setSystemTime(NOW + 86_400_000);
  now().recordAnswer(answered('w-kate', true), 'new');
  vi.setSystemTime(NOW);
  online.isClosed = true;
  now().finishLesson(lesson());
  await sync();
  const events = [...outbox.oldest(2).values()];
  expect(events.map(({ kind }) => kind)).toEqual(['answer', 'lesson']);
  expect(events[1]).toMatchObject({ day: TODAY, at: new Date(NOW).toISOString() });
  expect(now().progress.xpByDay).toEqual({ [TODAY]: 15 });

  online.isClosed = false;
  await sync();
  expect(online.saved().xpByDay).toEqual({ [TODAY]: 15 });
});

test('an answer that comes too late undoes nothing', async () => {
  const { sync, now, store, progress } = open(online.server);
  now().finishLesson(lesson());
  await sync();
  const old = online.saved();
  now().finishLesson(lesson());
  await sync();
  store.takeOver(old);
  expect(progress().lessonsDone).toEqual({ 'raides-1': 2 });

  // Newer, but without what hasn't been sent.
  now().setDailyGoal(50);
  store.takeOver({ ...old, revision: 99 });
  expect(progress()).toMatchObject({ lessonsDone: { 'raides-1': 2 }, dailyGoal: 50 });
});

test('something done while events are on their way is sent right after', async () => {
  const { sync, now, outbox } = open(online.server);
  await sync();
  const send = online.server.send;
  vi.spyOn(online.server, 'send').mockImplementationOnce(async (events, learner) => {
    now().finishLesson(lesson('raides-2'));
    return send(events, learner);
  });
  now().finishLesson(lesson());
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
  expect(outbox.isEmpty()).toBe(true);
});

test('two tabs take turns, and one sends what both have', async () => {
  const [one, two] = [open(online.server), open(online.server)];
  one.now().finishLesson(lesson('raides-1'));
  two.now().finishLesson(lesson('labas-1'));
  await Promise.all([one.sync(), two.sync()]);
  expect(online.guests.size).toBe(1);
  expect(online.log.filter((what) => what.startsWith('send'))).toEqual(['send 2']);
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'labas-1': 1 });
});

test('hiding the page sends what is waiting', async () => {
  const { sync, now, outbox } = open(online.server);
  await sync();
  now().setDailyGoal(30);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.waitFor(() => expect(outbox.isEmpty()).toBe(true));
  expect(online.saved().settings.dailyGoal).toBe(30);
});

test('nothing is asked without a connection', async () => {
  vi.stubGlobal('navigator', { onLine: false, locks: fakeLocks() });
  await open(online.server).sync();
  expect(online.log).toEqual([]);
});

test('without storage or a safe address, progress stays in the browser', () => {
  expect(canSync(localStorage)).toBe(true);
  expect(canSync(null)).toBe(false);
  // What browsers leave out on an address without https.
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
  expect(canSync(localStorage)).toBe(false);

  const { getSnapshot } = createProgressStore({ course });
  getSnapshot().begin({ reason: 'family', level: 1, dailyGoal: 30 });
  getSnapshot().recordAnswer(answered('w-kate', false), 'new');
  getSnapshot().finishLesson(lesson());
  expect(createProgressStore({ course }).getSnapshot()).toMatchObject({
    xpToday: 15,
    progress: { hearts: 4 },
  });
});

test('what fits nowhere is only safe once it was sent', async () => {
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, outbox });
  const sync = startSync({ store, outbox, aside: createOutbox(localStorage, ASIDE), server: online.server });
  store.getSnapshot().finishLesson(lesson());
  await sync?.send();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  online.isClosed = true;
  store.getSnapshot().finishLesson(lesson());
  await sync?.send();
  expect(sync?.wouldLoseSomething()).toBe(true);
  online.isClosed = false;
  await sync?.send();
  expect(sync?.wouldLoseSomething()).toBe(false);
});

test('when storage is full, nobody can sign in, nothing is sent and the app works', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, outbox });
  // Without this, the page doesn't offer to sign in, which could lose the guest's progress.
  expect(
    startSync({ store, outbox, aside: createOutbox(localStorage, ASIDE), server: online.server }),
  ).toBeNull();
  store.getSnapshot().finishLesson(lesson());
  expect(store.getSnapshot().xpToday).toBe(15);
  expect(online.log).toEqual([]);
  expect(localStorage.getItem(GUEST_KEY)).toBeNull();
});
