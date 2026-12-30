import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { LessonResult } from '@/app/services';
import { createOutbox, type ProgressEvent } from './outbox';
import { blankProgress, dayOf } from './progress';
import type { Snapshot } from './progress-sent';
import { createProgressStore, PROGRESS_KEY } from './progress-store';
import { canSync, GUEST_KEY, type ProgressServer, startSync } from './progress-sync';
import { answered, course } from './test-helpers';

const NOW = new Date(2026, 11, 29, 18, 30).getTime();
const TODAY = dayOf(NOW);
const lesson = (lessonId = 'raides-1'): LessonResult => ({
  lessonId,
  kind: 'new',
  answers: [],
  mistakes: 0,
  seconds: 1,
});

/** Keeps guests as the API does, but only counts lessons and settings. A closed one is out of reach. */
function fakeServer() {
  const guests = new Map<string, { snapshot: Snapshot; ids: Set<string> }>();
  const log: string[] = [];
  let cookie: string | null = null;
  const blank = (): Snapshot => ({
    learner: crypto.randomUUID(),
    revision: 0,
    hearts: 5,
    nextHeartAt: null,
    lessonsDone: {},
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
      if (!guests.has(key)) guests.set(key, { snapshot: blank(), ids: new Set() });
      cookie = key;
      return current().snapshot;
    },
    async import({ id, progress }) {
      reached('import');
      const guest = current();
      if (guest.ids.has(id)) return guest.snapshot;
      if (guest.ids.size) return 'refused';
      guest.ids.add(id);
      guest.snapshot = { ...progress, learner: guest.snapshot.learner, revision: 1 };
      return guest.snapshot;
    },
    async send(events) {
      reached(`send ${events.length}`);
      const guest = current();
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
  };
  const state = {
    server,
    guests,
    log,
    isClosed: false,
    refusedId: '',
    loseCookie: () => {
      cookie = null;
    },
    saved: () => current().snapshot,
  };
  return state;
}

/** A tab with the app in it. */
function open(server: ProgressServer) {
  const outbox = createOutbox(localStorage);
  const store = createProgressStore({ course, outbox });
  const sync = startSync({ store, outbox, server });
  return {
    store,
    outbox,
    sync,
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
  };
  outbox.add(event, NOW + 1000);
  await sync();
  expect(online.saved().lessonsDone).toEqual({ 'raides-1': 1, 'raides-2': 1 });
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
    open(online.server).now().finishLesson(lesson());
    full.mockRestore();

    const { sync, progress, outbox } = open(online.server);
    await sync();
    expect(online.saved().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(progress().lessonsDone).toEqual({ 'raides-1': 5 });
    expect(outbox.isEmpty()).toBe(true);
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

  test('leaves out what the server would refuse', async () => {
    const damaged = {
      ...old,
      lessonsDone: { 'raides-1': 1.4, 'Not an id': 1 },
      xpByDay: { [TODAY]: 12.6, yesterday: 5, '2026-02-31': 5 },
      dailyGoal: 0.2,
      items: { 'w-kate': { strength: 2, dueAt: 1.5 }, 'w-suo': { strength: 1, dueAt: 1e300 } },
    };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(damaged));
    const send = vi.spyOn(online.server, 'import');
    await open(online.server).sync();
    expect(send.mock.calls[0]?.[0].progress).toEqual({
      hearts: 5,
      nextHeartAt: null,
      lessonsDone: { 'raides-1': 1 },
      xpByDay: { [TODAY]: 13 },
      items: {
        'w-kate': { strength: 2, dueAt: '1970-01-01T00:00:00.002Z' },
        'w-suo': { strength: 1, dueAt: '9999-12-31T00:00:00.000Z' },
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
  vi.spyOn(online.server, 'send').mockImplementationOnce(async (events) => {
    now().finishLesson(lesson('raides-2'));
    return send(events);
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

test('when storage is full, nothing is sent and the app works', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  const { sync, now } = open(online.server);
  now().finishLesson(lesson());
  await sync();
  expect(now().xpToday).toBe(15);
  expect(online.log).toEqual([]);
  expect(localStorage.getItem(GUEST_KEY)).toBeNull();
});
