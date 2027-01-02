import AxeBuilder from '@axe-core/playwright';
import { devices, expect, type Page, test } from '@playwright/test';
import type { Pair, SaidNumber, Table, Talk } from '../../web/src/types';
import { checkButtons } from './buttons';
import { answer, answerWrongly, inLesson, listen, momentOn, playLesson, skipMoment, teach } from './learner';

/*
 * Runs axe on every page and exercise, in light and dark, and measures the buttons, also on the smallest phone. Axe
 * finds missing names, weak contrast and wrong roles. It can't tell whether the order of things makes sense, or whether
 * a name says the right thing.
 */

// Colours are measured, so nothing may be halfway through fading in.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  await listen(page);
});
test.afterEach(() => expect([...new Set(problems)]).toEqual([]));

/** Presses a button, and leaves out the moment that can come after it. */
async function press(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name }).click();
  await skipMoment(page);
}

async function inspect(page: Page, what: string, part = 'html') {
  if (process.env.SHOTS)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `${process.env.SHOTS}/${page.viewportSize()?.width}-${what.replaceAll(' ', '-')}-${colorScheme}.png`,
        fullPage: true,
      });
      if ((page.viewportSize()?.width ?? 999) < 500 && colorScheme === 'light') {
        const v = page.viewportSize();
        await page.setViewportSize({ width: 320, height: 568 });
        await page.waitForTimeout(150);
        await page.screenshot({
          path: `${process.env.SHOTS}/320-${what.replaceAll(' ', '-')}.png`,
          fullPage: true,
        });
        if (v) await page.setViewportSize(v);
      }
    }
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(() => {
      const ending = document
        .getAnimations()
        .filter((one) => one.effect?.getTiming().iterations !== Infinity);
      return Promise.allSettled(ending.map((one) => one.finished));
    });
    const { violations } = await new AxeBuilder({ page }).include(part).analyze();
    for (const { id, nodes } of violations)
      for (const { target, any } of nodes)
        problems.push(`${what}, ${colorScheme}: ${id} at ${target.join(' ')} ${any[0]?.message ?? ''}`);
  }
  const usual = page.viewportSize();
  const isPhone = usual && usual.width < 500;
  for (const size of isPhone ? [usual, { width: 320, height: 568 }] : [usual]) {
    if (isPhone && size) await page.setViewportSize(size);
    for (const problem of await checkButtons(page)) problems.push(`${what}, ${size?.width} wide: ${problem}`);
    // In the app, only the part between the bars scrolls on a phone. The pages to read before it scroll as a whole.
    const isApp = !/^\/(guides.*)?$/.test(new URL(page.url()).pathname);
    const tooHigh = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (isPhone && isApp && (await tooHigh()) > 0)
      problems.push(`${what}, ${size?.width} wide: the whole page scrolls, by ${await tooHigh()}`);
  }
  if (isPhone) await page.setViewportSize(usual);
}

test('the guides', async ({ page }) => {
  await page.goto('/guides');
  await inspect(page, 'all guides');
  const search = page.getByRole('searchbox');
  await search.fill('ending');
  await inspect(page, 'guides found');
  await search.fill('weather');
  await inspect(page, 'no guide found');
  await press(page, 'Show all guides');
  const cards = page.getByRole('main').getByRole('link');
  const guides = await cards.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  expect(guides.length).toBeGreaterThan(0);
  for (const guide of guides) {
    await page.goto(guide);
    await inspect(page, guide);
  }
});

test('the first visit and the placement test', async ({ page }) => {
  await page.goto('/');
  await inspect(page, 'front page');
  await press(page, 'umi');
  await expect(page.getByText('Not quite.')).toBeVisible();
  await inspect(page, 'front page, answered');
  await page.getByRole('link', { name: 'I know some already' }).click();
  await expect(page.getByRole('button', { name: 'Just curious' })).toBeVisible();
  await inspect(page, 'reason');
  await press(page, 'Just curious');
  await press(page, 'Continue');
  await inspect(page, 'daily goal');
  await press(page, /^Regular/);
  await press(page, 'Continue');
  await inspect(page, 'before the test');
  await press(page, 'Start the test');
  for (let n = 0; n < 2; n++) {
    await answerWrongly(page);
    await press(page, 'Continue');
  }
  await expect(page.getByRole('heading', { name: 'You start at level' })).toBeVisible();
  await inspect(page, 'level found');
});

/** Starts as someone who has learnt something. Call it before the first page. */
const saveProgress = (page: Page, progress: object) =>
  page.addInitScript((saved) => {
    localStorage['gandrius-progress'] ??= JSON.stringify({ version: 1, updatedAt: 1, ...saved });
  }, progress);

test('the pages around lessons', async ({ page }) => {
  await page.goto('/lesson/raides-1');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await inspect(page, 'results');
  await press(page, 'Continue');
  await inspect(page, 'streak');

  // Words here have something under "Where you missed it".
  const at = new Date().toISOString();
  const mistakes = [
    { itemId: 'd-cukraus', exercise: 'ending', given: 'ų', at },
    { itemId: 'w-kate', exercise: 'picture', given: 'w-suo', at },
  ];
  await page.route('**/api/progress/mistakes/**', (route) => route.fulfill({ json: { mistakes } }));

  for (const [path, heading] of [
    ['/topic/raides', 'Raidės'],
    ['/topic/kambarys', 'Kambarys'],
    ['/practise', 'Practise'],
    ['/words', 'My words'],
    ['/words/w-kate', 'katė'],
    ['/words/3w-senas', 'senas'],
    ['/settings', 'Settings'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeAttached();
    if (path.startsWith('/words/'))
      await expect(page.getByRole('heading', { name: 'Where you missed it' })).toBeVisible();
    await inspect(page, path);
  }
  await page.goto('/words/w-kate');
  await press(page, 'I know this');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await inspect(page, 'a word that they know');
  await page.getByRole('link', { name: 'Back to my words' }).click();
  await expect(page.getByText('You know it')).toBeAttached();
  await inspect(page, 'my words with one that they know');
});

test('the pages that need no lesson first', async ({ page }) => {
  for (const [path, heading] of [
    ['/privacy', 'What we save'],
    ['/terms', 'Terms of use'],
    ['/emails/off/AAAA/streak', 'Switch off streak reminders?'],
    ['/nowhere', 'Page not found'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeAttached();
    await inspect(page, path);
  }
  await page.goto('/emails/off/AAAA/away');
  await press(page, 'Switch them off');
  await expect(page.getByRole('heading', { name: 'Emails after a break are off' })).toBeVisible();
  await inspect(page, 'an email switched off');
});

test('your endings', async ({ page }) => {
  await saveProgress(page, {
    items: Object.fromEntries(
      ['d-cukraus', '2d-neturiu-brolio', 'd-pienu', 'b-tu'].map((id, strength) => [
        id,
        { strength: strength + 2, dueAt: Date.now() + 1e9 },
      ]),
    ),
  });
  const mistake = { itemId: 'd-cukraus', exercise: 'ending', given: 'ų', at: new Date().toISOString() };
  await page.route('**/api/progress/mistakes/**', (route) =>
    route.fulfill({ json: { mistakes: [mistake] } }),
  );
  await page.goto('/endings');
  await expect(page.getByRole('heading', { level: 1, name: 'Your endings' })).toBeVisible();
  await inspect(page, 'cases');
  await press(page, 'Verbs');
  await inspect(page, 'verbs');
  await page.goto('/endings/genitive');
  await expect(page.getByRole('heading', { name: 'Missed lately' })).toBeVisible();
  await inspect(page, 'the genitive');
});

test('cards', async ({ page }) => {
  const items = Object.fromEntries(
    ['4w-ranksluostis', 'w-kate'].map((id) => [id, { strength: 2, dueAt: 1 }]),
  );
  await saveProgress(page, { items });
  await page.goto('/practice/cards');
  for (const judged of ['Not yet', 'I knew it']) {
    const word = await page.getByRole('heading', { level: 1 }).innerText();
    await inspect(page, `the front of ${word}`);
    await press(page, 'Turn it over');
    await inspect(page, `the back of ${word}`);
    await press(page, judged);
  }
});

test('without a connection', async ({ page }) => {
  let hasCourse = true;
  await page.route(/\/api\/course/, (route) => {
    const isPart = /\/(lessons|topics)\//.test(route.request().url());
    return isPart || !hasCourse ? route.abort() : route.fallback();
  });
  for (const path of ['/lesson/raides-1', '/topic/raides']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: 'Go to Learn' })).toBeVisible();
    await inspect(page, `${path} can’t load`);
  }
  hasCourse = false;
  await page.goto('/learn/1');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await inspect(page, 'nothing can load');
});

const LEARNER = '01a2c310-fc40-7a0b-a501-315501960732';

/** Answers what a test sets, also when it changes later. */
async function answerAccount(page: Page) {
  const state = {
    isOffline: false,
    account: {
      learner: null as string | null,
      waysToSignIn: [] as object[],
      hasJustSignedIn: false,
      isOfferDue: false,
      hasTwoSteps: false,
      hasRole: false,
      needsSecondStep: false,
      offered: ['google', 'email', 'passkey'],
    },
  };
  await page.route('**/api/account', (route) =>
    state.isOffline ? route.abort() : route.fulfill({ json: state.account }),
  );
  return state;
}

/** Someone with an account, on the settings page. */
async function openAccount(page: Page) {
  const state = await answerAccount(page);
  Object.assign(state.account, {
    learner: LEARNER,
    waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  });
  await page.route(/api\/progress/, (route) => route.abort());
  await page.route('**/api/account/passkeys', (route) =>
    route.fulfill({ json: [{ id: 'AQ', name: 'Safari on an iPhone', createdAt: '2026-12-30T10:00:00Z' }] }),
  );
  // The menu of the admin panel asks for these. A test about them answers itself, which then counts.
  await page.route('**/api/admin/changes', (route) =>
    route.fulfill({
      json: { live: null, seen: null, isSame: true, lines: [], topics: [], newWords: [], problems: [] },
    }),
  );
  await page.route('**/api/admin/answers', (route) =>
    route.fulfill({ json: { toDecide: [], decided: [], editing: 'on' } }),
  );
  await page.goto('/privacy');
  await page.evaluate((id) => {
    const saved = JSON.parse(localStorage.getItem('gandrius-progress') ?? '{"version":1}');
    localStorage.setItem('gandrius-progress', JSON.stringify({ ...saved, learner: id }));
  }, LEARNER);
  await page.goto('/settings');
  await expect(page.getByText('ona@example.com')).toBeVisible();
  return state;
}

test('before signing in', async ({ page }) => {
  await answerAccount(page);
  await page.goto('/settings?sign-in=failed');
  await expect(page.getByRole('dialog', { name: 'Signing in didn’t work' })).toBeVisible();
  await inspect(page, 'sign-in problem');
  await press(page, 'OK');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await inspect(page, 'settings of a guest');
  await page.goto('/settings/notifications');
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await inspect(page, 'notifications of a guest');
});

test('the settings of an account', async ({ page }) => {
  await openAccount(page);
  await inspect(page, 'settings of an account');
  await page.getByRole('link', { name: /^Signing in/ }).click();
  await expect(page.getByText('Safari on an iPhone')).toBeVisible();
  await inspect(page, 'the ways to sign in');
  await press(page, 'Add your email');
  // It asks the server first, so the dialog can come later than the press.
  await expect(page.getByRole('dialog', { name: 'Is it you?' })).toBeVisible();
  await inspect(page, 'signing in again');
  await press(page, 'Close');
  await expect(page.getByRole('button', { name: 'Add your email' })).toBeFocused();
  await page.route('**/api/account/emails?*', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            address: 'ona@example.com',
            streakReminder: true,
            weeklySummary: false,
            beenAway: false,
            timeZone: 'Europe/Vilnius',
          },
        })
      : route.abort(),
  );
  await page.goto('/settings/notifications');
  await page.getByRole('switch', { name: /^Weekly summary/ }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await inspect(page, 'notifications');
  await page.goto('/settings/email');
  await expect(page.getByLabel('Your email address')).toBeVisible();
  await inspect(page, 'adding an address');
  await page.goto('/settings/sign-in');
  await press(page, 'Delete account');
  await inspect(page, 'deleting an account');
  await press(page, 'Close');
  await press(page, /^Remove the passkey/);
  await inspect(page, 'removing a passkey');
});

test('what stays for someone with a role in the admin panel', async ({ page }) => {
  const state = await openAccount(page);
  Object.assign(state.account, { hasRole: true, hasJustSignedIn: true });
  await page.route(/api\/account(\/passkeys\/AQ)?\?learner=/, (route) => route.fulfill({ status: 422 }));
  await page.goto('/settings/sign-in');
  await press(page, /^Remove the passkey/);
  await press(page, 'Remove it');
  await expect(page.getByRole('dialog', { name: 'This is your only key' })).toBeVisible();
  await inspect(page, 'the only key');
  await press(page, 'OK');
  await press(page, 'Delete account');
  await press(page, 'Delete account');
  await expect(page.getByRole('dialog', { name: 'You’re the only admin' })).toBeVisible();
  await inspect(page, 'the only admin');
});

test('the admin panel', async ({ page, isMobile }) => {
  const state = await openAccount(page);
  Object.assign(state.account, { hasRole: true });
  const me = {
    learner: LEARNER,
    name: 'Ona',
    role: 'admin',
    rights: ['check-lines', 'edit-course', 'make-recordings'],
  };
  let isOpen = false;
  await page.route('**/api/admin/me', (route) =>
    route.fulfill(isOpen ? { json: me } : { status: 403, json: {} }),
  );
  const recording = { text: 'dovana', hash: 'a'.repeat(64), voice: 'alice', way: 'sentence', number: 1 };
  const line = (id: string, lt: string, en: string) => ({
    id,
    topicId: 'gimtadienis',
    kind: 'phrase',
    lt,
    en,
    textHash: id.padEnd(64, '0'),
    recording: { ...recording, says: 'Čia yra dovana.', meaning: 'This is a present.' },
    newRecordings: 1,
  });
  await page.route('**/api/admin/lines', (route) =>
    route.fulfill({
      json: {
        topics: [{ id: 'gimtadienis', name: 'Mano gimtadienis', translation: 'My birthday', level: 1 }],
        lines: [
          line(
            'd1',
            'Aš norėčiau susitarti dėl vizito pas gydytoją.',
            'I would like to make an appointment.',
          ),
          line('d2', 'dovana', 'present'),
          {
            ...line('d3', 'Kada tavo gimtadienis?', 'When is your birthday?'),
            recording: null,
            newRecordings: 0,
          },
          {
            ...line('d4', 'Su gimtadieniu!', 'Happy birthday!'),
            recording: { ...recording, hash: 'd'.repeat(64) },
            newest: { ...recording, hash: 'e'.repeat(64), voice: 'rima', way: 'alone' },
          },
        ],
      },
    }),
  );
  const wrong = {
    ...{ id: 'c4', lineId: 'd4', subject: 'sound', hash: 'd'.repeat(64), isRight: false },
    ...{
      note: 'the stress is on the wrong syllable',
      by: 'Jonas',
      isMine: false,
      at: '2026-12-12T10:00:00Z',
    },
  };
  await page.route('**/api/admin/checks', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [wrong, { ...wrong, id: 'c5', lineId: 'd2', hash: 'b'.repeat(64) }] })
      : route.abort(),
  );
  await page.goto('/settings');
  await page.getByRole('link', { name: /^Admin/ }).click();
  await expect(page.getByRole('heading', { name: 'Is it you?' })).toBeVisible();
  await inspect(page, 'opening the panel');

  isOpen = true;
  await page.goto('/admin/check');
  await expect(page.getByRole('heading', { name: /^Aš norėčiau/ })).toBeFocused();
  await inspect(page, 'checking a line');
  if (isMobile) {
    await press(page, 'Menu');
    await inspect(page, 'the menu of the panel', '[role=menu]');
    await page.keyboard.press('Escape');
  }
  await press(page, 'Text is wrong');
  await expect(page.getByText('One answer is waiting')).toBeVisible();
  await inspect(page, 'after a wrong one, without a connection');
  await press(page, 'Add a note');
  await expect(page.getByLabel('Note')).toBeFocused();
  await inspect(page, 'a note');
  await press(page, 'Close');
  await press(page, 'Skip');
  await inspect(page, 'a line without sound');
  await press(page, 'Skip');
  await expect(page.getByText(/^It’s new/)).toBeVisible();
  await inspect(page, 'a line with a new recording');
  await press(page, 'Skip');
  await inspect(page, 'the end of the lines');
  await page.getByRole('link', { name: 'See the list' }).click();
  await expect(page.getByRole('row')).toHaveCount(5);
  await inspect(page, 'the list of lines');

  await page.route('**/api/admin/recordings?*', (route) =>
    route.fulfill({
      json: [
        {
          recording: { ...recording, voice: 'rima', way: 'words-before', number: null, hash: 'b'.repeat(64) },
        },
        {
          recording: { ...recording, says: 'Čia yra dovana.', meaning: 'This is a present.' },
          isSpoken: true,
        },
      ].map((one) => ({
        addedAt: '2026-12-12T10:00:00Z',
        isSpoken: false,
        reads: 'Čia yra dovana. DoVAna.',
        ...one,
      })),
    }),
  );
  await page.route('**/api/admin/recordings/credits', (route) =>
    route.fulfill({ json: { canMake: true, used: [{ name: 'Ona', credits: 1240 }] } }),
  );
  await page.getByRole('link', { name: 'the recordings of dovana' }).click();
  await expect(
    page
      .getByRole(isMobile ? 'radio' : 'listitem')
      .filter(isMobile ? {} : { hasText: 'Rima' })
      .first(),
  ).toBeVisible();
  await inspect(page, 'the recordings of a line');
  if (isMobile) await press(page, 'Change how it’s made');
  await page.getByRole('radio', { name: /^In a sentence/ }).check();
  await press(page, /^Make a new one/);
  await expect(page.getByRole('alert')).toBeVisible();
  await inspect(page, 'how to make a recording, with a mistake');

  // Not answered until the pictures are taken, so one is being made.
  await page.route('**/api/admin/recordings', () => {});
  await page.goto('/admin/check/list?show=silent');
  await press(page, isMobile ? 'Make all, 22 credits' : 'Make one for each, 22 credits');
  await expect(page.getByText('Being made')).toBeVisible();
  await inspect(page, 'making one for each line');
});

test('people in the admin panel', async ({ page, isMobile }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true, hasJustSignedIn: true });
  const lina = '01a2c310-fc40-7a0b-a501-315501960799';
  const rights = ['check-lines', 'make-recordings', 'manage-people'];
  const person = (learner: string, name: string, role: string) => ({
    ...{
      learner,
      name,
      role,
      addresses: [`${name.toLowerCase()}@example.com`],
      since: '2026-12-28T10:00:00Z',
    },
    ...{ givenBy: role === 'editor' ? 'Ona' : null, lastHereAt: null },
  });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({ json: { learner: LEARNER, name: 'Ona', role: 'admin', rights } }),
  );
  await page.route('**/api/admin/people', (route) =>
    route.fulfill({
      json: {
        people: [person(LEARNER, 'Ona', 'admin'), person(lina, 'Lina', 'editor')],
        roles: [
          { role: 'editor', rights: ['check-lines'] },
          { role: 'admin', rights },
        ],
      },
    }),
  );
  await page.route('**/api/admin/people/find', (route) =>
    route.fulfill({
      json: [
        {
          ...{
            learner: lina,
            addresses: ['someone.with.a.very.long.address@example.com'],
            name: null,
            role: null,
          },
          ...{ learningSince: '2026-11-03T10:00:00Z', lastSeenAt: '2026-12-30T10:00:00Z' },
          ...{ hasPasskey: true, hasTwoSteps: true },
        },
      ],
    }),
  );
  await page.goto('/admin/people');
  await page.getByLabel('Their whole email address').fill('someone@example.com');
  await press(page, 'Find them');
  await page.getByLabel('Name that the others see').fill('Rūta');
  await inspect(page, 'giving someone a role');
  if (!isMobile)
    await expect(page.getByRole('link', { name: 'People' })).toHaveAttribute('aria-current', 'page');

  await press(page, 'Change Lina');
  await expect(page.getByRole('dialog', { name: 'Lina' })).toBeVisible();
  await inspect(page, 'changing a role');
  await press(page, 'Take the role away');
  await inspect(page, 'taking a role away');
  await press(page, 'Close');

  Object.assign(account, { hasJustSignedIn: false });
  await press(page, 'Change Lina');
  await expect(page.getByRole('dialog', { name: 'Is it you?' })).toBeVisible();
  await inspect(page, 'signing in again before changing a role');
});

test('the keys for Claude in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true, hasJustSignedIn: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({ json: { learner: LEARNER, name: 'Ona', role: 'admin', rights: ['use-claude'] } }),
  );
  const key = (id: string, name: string, lastUsedAt: string | null) => ({
    ...{ id, name, owner: 'Ona', lastUsedAt },
    ...{ madeAt: '2026-12-28T10:00:00Z', endsAt: '2027-03-28T10:00:00Z' },
  });
  const old = key('01a2c310-fc40-7a0b-a501-315501960701', 'My Claude', '2026-12-30T10:00:00Z');
  const made = key('01a2c310-fc40-7a0b-a501-315501960702', 'Claude on the computer at my work', null);
  await page.route('**/api/admin/keys', (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? [old]
          : { secret: `gandrius_${'a1B2'.repeat(10)}xyz`, key: made },
    }),
  );
  await page.goto('/admin/claude');
  await page.getByLabel(/^What to call it/).fill(made.name);
  await inspect(page, 'the keys for Claude');
  await press(page, 'Make a key');
  await expect(page.getByRole('heading', { name: 'Copy your new key now' })).toBeFocused();
  await inspect(page, 'a new key for Claude');
  await press(page, 'End My Claude');
  await expect(page.getByRole('dialog', { name: 'End “My Claude”?' })).toBeVisible();
  await inspect(page, 'ending a key');
});

/** Two topics with everything that a line can have, and six more for the levels. */
async function openCourseInPanel(page: Page) {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: {
        learner: LEARNER,
        name: 'Ona',
        role: 'admin',
        rights: ['check-lines', 'edit-course', 'see-insights'],
      },
    }),
  );
  const topic = (id: string, name: string, translation: string, level: number, lessons: string[][]) => ({
    ...{ id, name, translation, level, lessons, practice: [] },
    ...{ grammar: 'mėgstu + accusative, nemėgstu + genitive', problems: [], state: 'live' },
  });
  const line = (id: string, lt: string, en: string, more: object = {}) => ({
    ...{ id, lt, en, topicId: 'maistas', kind: 'phrase', textHash: id.padEnd(64, '0'), newRecordings: 0 },
    recording: { text: lt, hash: id.padEnd(64, '1'), voice: 'alice', way: 'alone' },
    ...{ change: 'none', problems: [], isHeld: false, isOut: false, ...more },
  });
  const topics = [
    topic('maistas', 'Ką aš mėgstu valgyti?', 'What do I like to eat?', 1, [
      ['l1', 'l2', 'l3'],
      ['l4', 'l5'],
    ]),
    { ...topic('gimtadienis', 'Mano gimimo diena', 'My birthday', 1, [['l1'], []]), state: 'waiting' },
    ...[2, 3, 4, 5, 6, 7].map((level) => topic(`t${level}`, 'Orai', 'The weather', level, [['l1']])),
  ];
  const lines = [
    line('l1', 'duona', 'bread'),
    line('l2', 'Aš mėgstu ledus.', 'I like ice cream.', { change: 'changed', isHeld: true }),
    line('l3', 'Aš norėčiau susitarti dėl vizito pas gydytoją.', 'I would like to make an appointment.', {
      ...{ change: 'new', problems: ['bad'], recording: null },
    }),
    line('l4', 'obuolys', 'apple', { isOut: true, change: 'taken-out' }),
    line('l5', 'Ar mėgsti pieną?', 'Do you like milk?'),
    line('w-kate', 'katė', 'cat', { topicId: 'gimtadienis', kind: 'word', isHeld: true, recording: null }),
    line('w-suo', 'šuo', 'dog', { topicId: 'gimtadienis', kind: 'word', isHeld: true }),
  ];
  await page.route('**/api/admin/lines', (route) =>
    route.fulfill({ json: { topics, lines, editing: 'on' } }),
  );
  const at = '2026-12-30T10:00:00Z';
  const check = { lineId: 'l5', isRight: true, note: null, by: 'Jonas', isMine: false, at };
  await page.route('**/api/admin/checks', (route) =>
    route.fulfill({
      json: [
        { ...check, id: '1', subject: 'text', hash: 'l5'.padEnd(64, '0') },
        { ...check, id: '2', subject: 'sound', hash: 'l5'.padEnd(64, '1') },
        { ...check, id: '3', subject: 'text', hash: 'w-kate'.padEnd(64, '0'), lineId: 'w-kate' },
      ],
    }),
  );
  await page.route('**/api/admin/insights/first-tries', (route) =>
    route.fulfill({ json: [{ id: 'l2', percentRight: 62 }] }),
  );
  await page.goto('/admin/course');
  await expect(page.getByRole('heading', { name: 'Lesson 2' })).toBeVisible();
}

test('the course in the admin panel', async ({ page, isMobile }) => {
  await openCourseInPanel(page);
  await inspect(page, 'a topic of the course');
  if (!isMobile) await expect(page.getByRole('link', { name: 'Level 7' })).toBeVisible();
  await press(page, 'Problems');
  await expect(page.getByText('1 line', { exact: true })).toBeVisible();
  await inspect(page, 'lines with a problem');

  await page.goto('/admin/course?topic=gimtadienis');
  await expect(page.getByText(/^Learners don’t have this topic yet/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark 1 as ready' })).toBeVisible();
  await inspect(page, 'a topic that waits');
  await page.getByRole('link', { name: 'Change the topic' }).click();
  await expect(page.getByRole('combobox', { name: 'Comes after' })).toBeVisible();
  await inspect(page, 'changing a topic');
  await page.goto('/admin/course');

  const written = {
    kind: 'phrase',
    lt: 'Man patinka sūris.',
    en: 'I like cheese.',
    alternatives: [],
    decoys: [],
  };
  const forms = ['geriu', 'geri', 'geria', 'geriame', 'geriate'];
  const table = { kind: 'table', lt: 'gerti', en: 'to drink', form: 'present', forms, decoys: ['gerk'] };
  const pair = suniMatoKate;
  const number = puseKeturiu;
  await page.route('**/api/admin/lines/preview', (route) => {
    const line =
      { table, pair, number, talk: atTheCafe }[route.request().postDataJSON().line.kind as string] ?? written;
    return route.fulfill({ json: { finished: { id: 'new-line', ...line }, problems: [] } });
  });
  await page.getByRole('link', { name: 'Add a line' }).click();
  await page.getByRole('textbox', { name: 'Lithuanian' }).fill(written.lt);
  await page.getByRole('textbox', { name: 'English' }).fill(written.en);
  await expect(page.getByRole('button', { name: 'Meaning' })).toBeVisible();
  await inspect(page, 'a new line');

  await press(page, 'Word');
  await page.getByRole('textbox', { name: /^Syllables/ }).fill('SŪ-ris');
  await inspect(page, 'a new word');

  await press(page, 'Table of a verb');
  await page.getByRole('textbox', { name: 'The verb' }).fill(table.lt);
  await expect(page.getByRole('row', { name: 'mes geriame' })).toBeVisible();
  await inspect(page, 'a new table');

  await press(page, 'Who and whom');
  await page.getByRole('textbox', { name: /^Lithuanian/ }).fill('[Šunį] mato katė.');
  await page.getByRole('textbox', { name: /^English/ }).fill('The cat [sees] the dog.');
  await page.getByRole('combobox', { name: 'Who does it' }).selectOption('katė (cat)');
  await page.getByRole('combobox', { name: 'Whom it’s done to' }).selectOption('šuo (dog)');
  await expect(page.getByText('Wrong: The dog sees the cat.')).toBeVisible();
  await inspect(page, 'a new pair');

  await press(page, 'Price, time or number');
  await page.getByRole('textbox', { name: 'Lithuanian' }).fill(puseKeturiu.lt);
  await page.getByRole('textbox', { name: 'English' }).fill(puseKeturiu.en);
  await page.getByRole('textbox', { name: /^In digits/ }).fill(puseKeturiu.shows);
  await expect(page.getByRole('heading', { name: puseKeturiu.question })).toBeVisible();
  await inspect(page, 'a new number');
});

test('a new talk in the admin panel', async ({ page }) => {
  await openCourseInPanel(page);
  await page.route('**/api/admin/lines/preview', (route) =>
    route.fulfill({ json: { finished: atTheCafe, problems: [] } }),
  );
  await page.getByRole('link', { name: 'Add a line' }).click();
  await press(page, 'Short talk');
  await page.getByRole('textbox', { name: /^What it’s called/ }).fill(atTheCafe.en);
  await page.getByRole('button', { name: 'Add a question' }).click();
  await page.getByRole('button', { name: 'Add a line' }).click();
  for (const [at, { lt, en }] of atTheCafe.turns.slice(0, 3).entries()) {
    const line = page.getByRole('group', { name: `Line ${at + 1}` });
    await line.getByRole('textbox', { name: 'Lithuanian' }).fill(lt);
    await line.getByRole('textbox', { name: 'English' }).fill(en);
  }
  for (const number of [1, 2, 3])
    for (const text of await page
      .getByRole('group', { name: `Question ${number}` })
      .getByRole('textbox')
      .all())
      await text.fill('Be pieno, prašau.');
  await expect(page.getByRole('region', { name: 'What does Ona say?' })).toBeVisible();
  await inspect(page, 'a new talk');
});

test('a talk in Check, and the sound of its lines', async ({ page, isMobile }) => {
  await openCourseInPanel(page);
  const at = '2026-12-30T10:00:00Z';
  const [id, topicId] = [atTheCafe.id, 'maistas'];
  const turns = atTheCafe.turns.map(({ who, lt, en }, place) => {
    const voice = place % 2 ? 'rima' : 'zilvinas';
    const recording = place ? { text: lt, hash: `${place}`.repeat(64), voice, way: 'alone' } : null;
    return { who, lt, en, voice, recording, newRecordings: 0, newest: null };
  });
  const talk = {
    ...{
      id,
      topicId,
      version: 1,
      kind: 'talk',
      lt: atTheCafe.lt,
      en: atTheCafe.en,
      textHash: 'a'.repeat(64),
    },
    ...{ recording: null, newRecordings: 0, newest: null, change: 'new', problems: [], isHeld: false },
    ...{ isOut: false, talk: { turns, questions: atTheCafe.questions } },
  };
  const topic = {
    id: topicId,
    name: 'Ką aš mėgstu valgyti?',
    translation: 'What do I like to eat?',
    level: 1,
  };
  const topics = [{ ...topic, grammar: '', lessons: [[]], practice: [[id]], problems: [], state: 'live' }];
  const check = { lineId: id, subject: 'sound', note: 'too fast', by: 'Jonas', isMine: false, at };
  const rights = ['check-lines', 'edit-course', 'make-recordings'];
  const { kind, lt, en, people, questions } = atTheCafe;
  const answers: Record<string, unknown> = {
    me: { learner: LEARNER, name: 'Ona', role: 'admin', rights },
    lines: { topics, lines: [talk], editing: 'on' },
    checks: [{ ...check, id: '1', hash: '2'.repeat(64), isRight: false }],
    recordings: [],
    'recordings/credits': { canMake: true, used: [] },
    [`lines/${id}`]: {
      ...{ id, topicId, version: 1, isHeld: false, isOut: false, finished: atTheCafe, live: null },
      ...{ change: 'new', problems: [], usedIn: [{ topicId, lesson: 1, isPractice: true }], history: [] },
      written: { kind, lt, en, people, turns: atTheCafe.turns, questions },
      editing: 'on',
    },
    'lines/preview': { finished: atTheCafe, problems: [] },
    changes: {
      live: { number: 14, since: at },
      lines: [{ line: talk, live: null, changes: [], by: 'Jonas', isGone: false, waits: false }],
      ...{ seen: 'seen-1', isSame: false, topics: [], newWords: [], problems: [], editing: 'on' },
    },
    releases: [],
  };
  await page.route('**/api/admin/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin/', '');
    return path in answers ? route.fulfill({ json: answers[path] }) : route.fallback();
  });

  await page.goto('/admin/check');
  await expect(page.getByRole('heading', { name: 'At the café' })).toBeVisible();
  await inspect(page, 'the text of a talk in Check');
  await press(page, 'The text is right');
  await expect(page.getByRole('button', { name: 'Sound is wrong' })).toBeVisible();
  await inspect(page, 'the sound of a line of a talk in Check');
  await page.goto('/admin/check/list?show=all');
  await expect(page.getByRole('row')).toHaveCount(6);
  await inspect(page, 'a talk in the list');
  await page.getByRole('link', { name: `the recordings of ${turns[0]?.lt}` }).click();
  if (isMobile) await press(page, 'Change how it’s made');
  await expect(page.getByText('Voice: Žilvinas')).toBeVisible();
  await inspect(page, 'how to make a recording for a talk');

  await page.goto(`/admin/course/line/${id}`);
  await expect(page.getByText('Learners hear the talk once')).toBeVisible();
  await inspect(page, 'a talk in the course');

  await page.goto('/admin/releases');
  await expect(page.getByRole('list', { name: 'The talk' })).toBeVisible();
  await inspect(page, 'a new talk before a release');
});

test('many lines at once in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: { learner: LEARNER, name: 'Ona', role: 'editor', rights: ['check-lines', 'edit-course'] },
    }),
  );
  const animal = (id: string, lt: string, en: string) => ({
    ...{ id, lt, en, topicId: 'seima', kind: 'word', textHash: id, newRecordings: 0, recording: null },
    ...{ change: null, problems: [], isHeld: false, isOut: false },
  });
  const animals = [animal('w-kate', 'katė', 'cat'), animal('w-suo', 'šuo', 'dog')];
  const family = { id: 'seima', name: 'Mano šeima', translation: 'My family', level: 1, grammar: '' };
  await page.route('**/api/admin/lines', (route) =>
    route.fulfill({
      json: {
        topics: [{ ...family, lessons: [['mama'], []], practice: [], problems: [], state: 'waiting' }],
        ...{ lines: animals, editing: 'on' },
      },
    }),
  );
  await page.route('**/api/admin/checks', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/admin/rules', (route) =>
    route.fulfill({ json: [{ name: 'turėti', reason: 'After turėti', forms: ['acc'] }] }),
  );
  const unknown = {
    message: 'not in the dictionary: brrolis',
    unknownWord: 'brrolis',
    suggestions: ['brolis'],
  };
  await page.route('**/api/admin/topics/seima/lines/preview', (route) =>
    route.fulfill({
      json: [
        { isNew: false, problems: [] },
        ...Array(4).fill({ isNew: true, problems: [] }),
        { isNew: true, problems: [unknown] },
      ],
    }),
  );
  await page.goto('/admin/course/add-many?topic=seima');
  await expect(page.getByText('The rules: turėti.')).toBeVisible();
  await inspect(page, 'a page for many lines');
  await page
    .getByRole('textbox', { name: 'The list' })
    .fill(
      'mama = mother\nTuriu {brolis:acc}. = I have a brother.\n  rule: turėti\n' +
        'gerti = to drink\n  time: present\n' +
        '[Šunį] mato katė. = The cat [sees] the dog.\n  who: katė\n  whom: šuo\n' +
        'Pusė keturių. = Half past three.\n  shows: 3:30\n' +
        'Practice 1\nMano brrolis yra gydytojas. = My brother is a doctor.\nsesuo\n' +
        'Talk: At the café\n  person: The waiter, zilvinas\n  person: Ona, rima\n' +
        '  The waiter: Ko norėtumėte? = What would you like?\n  Ona: Norėčiau arbatos. = I’d like some tea.\n' +
        '  question: What does Ona want? = Tea\n  wrong: Coffee\n  wrong: Milk\n' +
        '  reply to: 1\n  wrong: Štai jūsų sąskaita.\n  wrong: Ko norėtumėte?',
    );
  await expect(page.getByText('There already')).toBeVisible();
  await expect(page.getByText('Time: Present', { exact: true })).toBeVisible();
  await expect(page.getByText('At the café', { exact: true })).toBeVisible();
  await inspect(page, 'a list with problems');
});

test('releases in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: {
        learner: LEARNER,
        name: 'Ona',
        role: 'admin',
        rights: ['check-lines', 'edit-course', 'release'],
      },
    }),
  );
  const food = { id: 'maistas', name: 'Ką aš mėgstu valgyti?', translation: 'What do I like to eat?' };
  const changed = (id: string, lt: string, more: object = {}, changes: object[] = []) => ({
    line: {
      ...{ id, lt, en: 'purchase', topicId: 'maistas', kind: 'phrase', textHash: id, newRecordings: 0 },
      recording: { text: lt, hash: id.padEnd(64, '1'), voice: 'alice', way: 'alone' },
      ...{ change: 'changed', problems: [], isHeld: false, isOut: false, ...more },
    },
    ...{ live: lt, changes, by: 'Jonas', isGone: false, waits: 'isHeld' in more },
  });
  const lines = [
    changed('l1', 'Aš mėgstu ledus.', {}, [
      { field: 'english', before: 'I love ice cream.', after: 'I like ice cream.' },
      { field: 'alternatives', before: null, after: 'Man patinka ledai.' },
    ]),
    changed('l2', 'Kiek tai kainuoja?', { recording: null }, [
      { field: 'lithuanian', before: 'Kiek kainuoja?', after: 'Kiek tai kainuoja?' },
    ]),
    changed('l3', 'Nemegstu kavos.', { change: 'new', kind: 'drill', problems: ['bad'], recording: null }),
    changed('l4', 'Ar turite lojalumo kortelę?', { change: 'taken-out', isOut: true }),
    ...['Mokėsite kortele ar grynaisiais?', 'Kokia kaina?', 'Man reikia čekio.', 'Tai per brangu.'].map(
      (lt, at) => changed(`l${at + 5}`, lt, { change: 'new', isHeld: true }),
    ),
  ];
  await page.route('**/api/admin/lines', (route) =>
    route.fulfill({
      json: {
        topics: [
          { ...food, level: 1, lessons: [], practice: [], grammar: '', problems: [], state: 'live' },
          {
            ...{ id: 'skaiciai', name: 'Skaičiai', translation: 'Numbers', level: 1, grammar: '' },
            ...{ lessons: [[], []], practice: [], problems: [], state: 'waiting' },
          },
        ],
        ...{ lines: lines.map(({ line }) => line), editing: 'on' },
      },
    }),
  );
  await page.route('**/api/admin/checks', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/admin/changes', (route) =>
    route.fulfill({
      json: {
        live: { number: 14, since: '2026-12-28T10:00:00Z' },
        ...{
          seen: null,
          isSame: false,
          lines,
          topics: [
            { id: 'skaiciai', name: 'Skaičiai', translation: 'Numbers', state: 'waiting', changes: [] },
          ],
          newWords: ['Rima'],
          editing: 'on',
          problems: [{ id: 'l3', message: 'bad' }],
        },
      },
    }),
  );
  const version = (number: number, day: string, more: object = {}) => ({
    ...{ number, releasedAt: `2026-12-${day}T10:00:00Z`, by: 'Ona', isByServer: false },
    ...{ note: null, changedLines: 3, ...more },
  });
  await page.route('**/api/admin/releases', (route) =>
    route.fulfill({
      json: [
        version(14, '28', { note: 'More right answers' }),
        version(13, '21'),
        version(12, '08', { by: null, isByServer: true }),
      ],
    }),
  );
  await page.goto('/admin/releases');
  await expect(page.getByRole('heading', { name: 'Release version 15' })).toBeVisible();
  await inspect(page, 'the next release');
  await press(page, 'Show the lines of Ką aš mėgstu valgyti?');
  await inspect(page, 'the lines that wait');
  await press(page, 'Go back to it: version 13');
  await inspect(page, 'going back to a version');
});

test('the start of the admin panel', async ({ page }) => {
  const rights = ['check-lines', 'edit-course', 'decide-answers', 'see-insights', 'see-history'];
  const recording = {
    text: 'a',
    hash: 'a'.repeat(64),
    voice: 'alice',
    way: 'alone',
    says: null,
    meaning: null,
  };
  const line = (id: string) => ({
    ...{
      id,
      topicId: 'gimtadienis',
      kind: 'phrase',
      lt: 'Kada tavo gimtadienis?',
      en: 'When is your birthday?',
    },
    ...{ textHash: id.padEnd(64, '0'), recording: id === 'd1' ? null : recording, newRecordings: 0 },
    ...{ change: 'changed', problems: [], isHeld: false, isOut: false },
  });
  const lines = Array.from({ length: 1046 }, (_, number) => line(`d${number}`));
  const did = (kind: string, more: object) => ({
    ...{ kind, at: '2025-12-30T10:00:00Z', by: 'Ona', isByServer: false, about: null, lineId: null },
    ...more,
  });
  const answers: Record<string, unknown> = {
    me: { learner: LEARNER, name: 'Ona', role: 'admin', rights },
    lines: { topics: [], lines, editing: 'on' },
    checks: [],
    changes: {
      live: { number: 14, since: '2025-12-28T10:00:00Z' },
      ...{ seen: 'a', isSame: false, topics: [], newWords: [], editing: 'on' },
      problems: [{ id: 'd1', message: 'The dictionary doesn’t know a word.' }],
      lines: lines
        .slice(0, 7)
        .map((one) => ({ line: one, live: null, changes: [], by: 'Ona', isGone: false, waits: false })),
    },
    answers: { toDecide: Array.from({ length: 9 }, () => ({})), decided: [], editing: 'on' },
    history: {
      entries: [
        did('line-changed', { about: 'Aš mėgstu ledus.', lineId: 'd1' }),
        did('lines-checked', { lines: 120, by: 'Jonas' }),
        did('release-made-live', { release: 14 }),
      ],
      before: null,
    },
  };
  await page.route('**/api/admin/*', (route) => {
    const [name = ''] = new URL(route.request().url()).pathname.split('/').slice(-1);
    return route.fulfill({ json: answers[name] });
  });
  await page.goto('/admin');
  await expect(page.getByText('One problem stops the next release')).toBeVisible();
  await inspect(page, 'the start of the panel');
});

test('answers in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: {
        ...{ learner: LEARNER, name: 'Ona', role: 'admin' },
        rights: ['check-lines', 'edit-course', 'decide-answers', 'see-insights'],
      },
    }),
  );
  const topic = { topic: 'Ką aš mėgstu valgyti?', level: 1 };
  const ice = { id: 'p-ledus', lt: 'Aš mėgstu ledus.', en: 'I like ice cream.', ...topic };
  const milk = { id: 'p-pienas', lt: 'Ar mėgsti pieną?', en: 'Do you like milk?', ...topic };
  const at = '2026-12-30T10:00:00Z';
  await page.route('**/api/admin/answers', (route) =>
    route.fulfill({
      json: {
        toDecide: [
          { line: ice, given: 'Man patinka ledai.', exercises: ['typing'], people: 14 },
          { line: milk, given: 'Ar mėgsti pieno?', exercises: ['sentence', 'typing'], people: 5 },
        ],
        decided: [
          { line: milk, given: 'Ar tau patinka pienas?', isAccepted: true, by: 'Jonas', at },
          { line: ice, given: 'Aš mėgstu ledas.', isAccepted: false, by: null, at },
        ],
        editing: 'on',
      },
    }),
  );
  await page.goto('/admin/answers');
  await expect(page.getByRole('heading', { name: 'I like ice cream.' })).toBeVisible();
  await inspect(page, 'wrong answers');
  await press(page, 'Accepted');
  await expect(page.getByRole('link', { name: 'Open the line' })).toBeVisible();
  await inspect(page, 'accepted answers');
});

test('insights in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: {
        ...{ learner: LEARNER, name: 'Ona', role: 'admin' },
        rights: ['check-lines', 'edit-course', 'decide-answers', 'see-insights'],
      },
    }),
  );
  const learners = [18, 22, 21, 29, 34, 31, 42, 47, 12];
  await page.route('**/api/admin/insights/weeks', (route) =>
    route.fulfill({
      json: learners.map((count, at) => ({
        monday: new Date(Date.UTC(2026, 10, 2 + 7 * at)).toISOString().slice(0, 10),
        ...{ learners: count, newLearners: 12, backFromLastWeek: 24, lessonsFinished: 186 },
        percentRight: at === 2 ? null : 60 + at,
      })),
    }),
  );
  const line = (
    id: string,
    lt: string,
    en: string,
    exercise: string,
    percentRight: number,
    mistake?: string,
  ) => ({
    ...{ id, lt, en, exercise, percentRight, mistake: mistake ?? null },
    ...{ topic: 'Ką aš mėgstu valgyti?', level: 1, firstTries: 62 },
  });
  await page.route('**/api/admin/insights/lines*', (route) =>
    route.fulfill({
      json: [
        line('g-pieno', 'Nemėgstu pieno.', 'I don’t like milk.', 'ending', 8, 'ą'),
        line('p-pienas', 'Ar mėgsti pieną?', 'Do you like milk?', 'typing', 57, 'Ar tau patinka pienas?'),
        line('p-ledus', 'Aš mėgstu ledus.', 'I like ice cream.', 'meaning', 100),
      ],
    }),
  );
  await page.goto('/admin/insights');
  await expect(page.getByRole('link', { name: 'Nemėgstu pieno.' })).toBeVisible();
  await inspect(page, 'insights');
  await page.getByRole('button', { name: 'Numbers: Learners each week' }).click();
  await inspect(page, 'the numbers of a chart');
});

test('correcting a line in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: {
        learner: LEARNER,
        name: 'Ona',
        role: 'admin',
        rights: ['check-lines', 'edit-course', 'see-insights'],
      },
    }),
  );
  const text = {
    ...{ kind: 'phrase', lt: 'Aš megstu ledus.', en: 'I like ice cream.' },
    ...{ alternatives: ['Mėgstu ledus.', 'Man patinka ledai.'], decoys: ['ledai', 'nori'] },
  };
  const at = '2026-12-30T10:00:00Z';
  const change = { field: 'english', before: 'I like icecream.', after: 'I like ice cream.' };
  const line = {
    ...{ id: 'p-ledus', topicId: 'maistas', version: 7, written: text, isHeld: false, isOut: false },
    ...{ finished: { id: 'p-ledus', ...text }, live: null, change: 'new', editing: 'until-deployment' },
    problems: [{ message: 'not in the dictionary: megstu', unknownWord: 'megstu', suggestions: ['mėgstu'] }],
    usedIn: [{ topicId: 'maistas', lesson: 1, isPractice: false }],
    history: [{ kind: 'changed', at, by: 'Jonas', isWithClaude: true, changes: [change], before: text }],
  };
  await page.route('**/api/admin/lines', (route) =>
    route.fulfill({
      json: {
        topics: [
          {
            ...{ id: 'maistas', name: 'Ką aš mėgstu valgyti?', translation: 'What do I like to eat?' },
            ...{ level: 1, lessons: [['p-ledus']], practice: [], grammar: '', problems: [], state: 'live' },
          },
        ],
        lines: [
          {
            ...{ id: 'p-ledus', topicId: 'maistas', kind: 'phrase', lt: text.lt, en: text.en },
            ...{ textHash: '0'.repeat(64), newRecordings: 0, change: 'new', isHeld: false, isOut: false },
            recording: { text: text.lt, hash: '1'.repeat(64), voice: 'zilvinas', way: 'alone' },
            problems: ['not in the dictionary: megstu'],
          },
        ],
        editing: 'until-deployment',
      },
    }),
  );
  await page.route('**/api/admin/checks', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/admin/lines/p-ledus', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: line })
      : route.fulfill({
          status: 409,
          json: {
            isEditingOff: false,
            line: { ...line, written: { ...text, lt: 'Aš labai mėgstu ledus.' } },
          },
        }),
  );
  await page.route('**/api/admin/lines/preview', (route) =>
    route.fulfill({ json: { finished: { id: 'p-ledus', ...text, lt: 'Aš mėgstu ledus.' }, problems: [] } }),
  );
  await page.route('**/api/admin/insights/lines', (route) =>
    route.fulfill({
      json: [
        { id: 'p-ledus', exercise: 'typing', firstTries: 62, percentRight: 57, mistake: 'Aš mėgstu ledai.' },
        { id: 'p-ledus', exercise: 'meaning', firstTries: 40, percentRight: 93, mistake: null },
      ],
    }),
  );
  await page.goto('/admin/course/line/p-ledus');
  await expect(page.getByRole('heading', { name: 'As learners get it' })).toBeVisible();
  await inspect(page, 'correcting a line');

  await press(page, 'History of this line');
  await expect(page.getByText(/Jonas changed it/).last()).toBeVisible();
  await inspect(page, 'the history of a line');
  await press(page, 'Close');

  await press(page, 'Use mėgstu');
  await press(page, 'Add to wrong tiles');
  await press(page, 'Typing');
  await inspect(page, 'a line that isn’t saved yet');
  await press(page, /^Save$/);
  await expect(page.getByRole('dialog', { name: 'Claude changed this line too' })).toBeVisible();
  await inspect(page, 'two changes of the same line');
});

test('an ending drill in the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: { learner: LEARNER, name: 'Ona', role: 'admin', rights: ['check-lines', 'edit-course'] },
    }),
  );
  const written = {
    ...{ kind: 'frame', frame: 'Nemėgstu {kava:gen}.', rule: 'nemėgti', en: 'I don’t like coffee.' },
    avoid: ['ins'],
  };
  const hand = {
    ...{ kind: 'drill', lt: '[š]uo', en: 'dog', tip: 'š sounds like sh in shoe.' },
    options: [
      { text: 'š', name: null },
      { text: 's', name: 'without the mark' },
    ],
  };
  const finished = {
    ...{ kind: 'drill', id: 'd-kava', lt: 'Nemėgstu kav[os].', en: 'I don’t like coffee.' },
    options: [
      { text: 'a', name: 'nominative' },
      { text: 'os', name: 'genitive' },
      { text: 'ą', name: 'accusative' },
    ],
    tip: 'Say no, and the accusative turns into the genitive: kava becomes kavos.',
  };
  const lineOf = (id: string, text: object, item: object) => ({
    ...{ id, topicId: 'maistas', version: 7, written: text, isHeld: false, isOut: false, live: null },
    ...{ finished: { ...item, id }, change: 'none', editing: 'on', problems: [], usedIn: [], history: [] },
  });
  const listed = (id: string, lt: string) => ({
    ...{ id, topicId: 'maistas', kind: 'drill', lt, en: 'x', textHash: '0'.repeat(64), newRecordings: 0 },
    ...{ change: 'none', isHeld: false, isOut: false, recording: null, problems: [] },
  });
  const answers: Record<string, unknown> = {
    lines: {
      topics: [
        {
          ...{ id: 'maistas', name: 'Ką aš mėgstu valgyti?', translation: 'What do I like to eat?' },
          ...{
            level: 1,
            lessons: [['d-kava', 'd-suo']],
            practice: [],
            grammar: '',
            problems: [],
            state: 'live',
          },
        },
      ],
      lines: [listed('d-kava', 'Nemėgstu kavos.'), listed('d-suo', 'šuo')],
      editing: 'on',
    },
    checks: [],
    rules: [
      {
        ...{ name: 'nemėgti', reason: 'Say no, and the accusative turns into the genitive' },
        forms: ['gen'],
      },
    ],
    'lines/d-kava': lineOf('d-kava', written, finished),
    'lines/d-suo': lineOf('d-suo', hand, hand),
  };
  for (const [path, json] of Object.entries(answers))
    await page.route(`**/api/admin/${path}`, (route) => route.fulfill({ json }));

  await page.goto('/admin/course/line/d-kava');
  await expect(page.getByRole('heading', { name: 'Made by the grammar rules' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Rule' })).toContainText('Say no');
  await inspect(page, 'an ending drill');
  await page.goto('/admin/course/line/d-suo');
  await expect(page.getByRole('button', { name: 'Add a choice' })).toBeVisible();
  await inspect(page, 'a drill written by hand');
});

test('the history of the admin panel', async ({ page }) => {
  const { account } = await openAccount(page);
  Object.assign(account, { hasRole: true });
  await page.route('**/api/admin/me', (route) =>
    route.fulfill({
      json: { learner: LEARNER, name: 'Ona', role: 'admin', rights: ['check-lines', 'see-history'] },
    }),
  );
  const recording = { text: 'dovana', hash: 'a'.repeat(64), voice: 'alice', way: 'list' };
  const did = (kind: string, by: string | null, more: object) => ({
    ...{ kind, by, isByServer: !by, at: '2026-12-28T18:42:00Z', ...more },
  });
  await page.route('**/api/admin/history*', (route) =>
    route.fulfill({
      json: route.request().url().includes('words=')
        ? { entries: [], before: null }
        : {
            entries: [
              did('recording-chosen', 'Ona', {
                about: 'Aš norėčiau susitarti dėl vizito pas gydytoją.',
                recordingBefore: recording,
                recordingAfter: { ...recording, voice: 'zilvinas', way: 'words-before' },
              }),
              did('line-changed', 'Ona', {
                isWithClaude: true,
                ...{ about: 'Aš nemėgstu pieno.', lineId: '1p-as-nemegstu-pieno' },
                changes: [
                  { field: 'lithuanian', before: 'Aš nemėgstu pienas.', after: 'Aš nemėgstu pieno.' },
                  { field: 'alternatives', before: null, after: 'Nemėgstu pieno.' },
                ],
              }),
              did('lines-checked', 'Jonas', { about: 'Mano šeima', lines: 24 }),
              did('role-given', 'Ona', { about: 'Rūta', roleAfter: 'editor' }),
              did('release-made-live', null, { at: '2026-12-27T20:04:00Z', release: 14 }),
            ],
            before: '2026-12-14T00:00:00Z',
          },
    }),
  );
  await page.goto('/admin/history');
  await expect(page.getByRole('row')).toHaveCount(7);
  await inspect(page, 'the history');
  await page.getByRole('searchbox').fill('nobody');
  await expect(page.getByText('Nothing here fits that.')).toBeVisible();
  await inspect(page, 'a history without rows');
});

test('what a signed-in person is asked', async ({ page }) => {
  const { account } = await openAccount(page);
  // Settings are saved like answers, and nothing can be sent.
  await page.getByRole('switch', { name: /^Sound effects/ }).click();
  await press(page, 'Sign out');
  await expect(page.getByRole('dialog', { name: /^Your last answers/ })).toBeVisible();
  await inspect(page, 'signing out with unsaved answers');
  await press(page, 'Stay signed in');
  const guest = await page.evaluate((id) => {
    const saved = localStorage.getItem('gandrius-guest') ?? '{}';
    localStorage.setItem(
      'gandrius-guest',
      JSON.stringify({ import: null, ...JSON.parse(saved), key: 'a', account: id }),
    );
    return saved;
  }, LEARNER);
  await page.goto('/settings');
  await expect(page.getByRole('dialog', { name: /^Add the progress/ })).toBeVisible();
  await inspect(page, 'adding the progress of a guest');
  await page.evaluate((saved) => localStorage.setItem('gandrius-guest', saved), guest);
  Object.assign(account, { hasJustSignedIn: true, isOfferDue: true });
  await page.goto('/signed-in');
  await expect(page.getByRole('heading', { name: 'Sign in faster next time' })).toBeVisible();
  await inspect(page, 'offering a passkey');
});

test('signing in with two steps', async ({ page }) => {
  const state = await openAccount(page);
  await page.route('**/api/account/two-step/new?*', (route) =>
    route.fulfill({
      json: { secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/Gandrius?secret=JBSWY3DPEHPK3PXP' },
    }),
  );
  await page.route('**/api/account/two-step?*', (route) =>
    route.fulfill({
      json: { result: 'on', recoveryCodes: Array.from({ length: 10 }, (_, each) => `2FBQC-9XKD${each}`) },
    }),
  );
  await page.goto('/settings/two-step');
  await expect(page.getByRole('button', { name: 'Set it up' })).toBeVisible();
  await inspect(page, 'adding an authenticator app');
  await press(page, 'Set it up');
  await expect(page.getByRole('img', { name: /^QR code/ })).toBeVisible();
  await inspect(page, 'the QR code');
  await page.getByLabel('The six digits').fill('012345');
  await expect(page.getByRole('heading', { name: 'Save your recovery codes' })).toBeVisible();
  await inspect(page, 'recovery codes');
  const usual = page.viewportSize();
  // Nobody can see them again, so no letter may be cut off when the text is twice as large.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  for (const code of await page.getByRole('listitem').all()) {
    const isWhole = await code.evaluate((one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      const { left, right } = range.getBoundingClientRect();
      return one.scrollWidth <= one.clientWidth && left >= 0 && right <= innerWidth;
    });
    expect(isWhole).toBe(true);
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  await page.setViewportSize({ width: 480, height: 320 });
  // Nobody can see them again, so the way out is after all of them.
  await expect(page.getByRole('button', { name: 'I’ve saved them' })).not.toBeInViewport();
  if (usual) await page.setViewportSize(usual);
  state.account.hasTwoSteps = true;
  await page.goto('/settings/sign-in');
  await press(page, 'Switch off two-step sign-in');
  await inspect(page, 'switching off the second step');
  state.isOffline = true;
  await page.goto('/signed-in');
  await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible();
  await inspect(page, 'signed in without a connection');
  state.isOffline = false;
  state.account.needsSecondStep = true;
  await page.goto('/signed-in');
  await expect(page.getByRole('heading', { name: 'One more step' })).toBeVisible();
  await inspect(page, 'the second step');
  await press(page, 'Use a recovery code');
  await inspect(page, 'a recovery code');
});

test('in a very low window, everything can be reached', async ({ page }) => {
  await page.route('**/api/account', (route) =>
    route.fulfill({
      json: {
        learner: null,
        waysToSignIn: [],
        hasJustSignedIn: false,
        isOfferDue: false,
        hasTwoSteps: false,
        hasRole: false,
        needsSecondStep: false,
        offered: ['google', 'email', 'passkey'],
      },
    }),
  );
  const browser = await page.context().newCDPSession(page);
  // A phone on its side, a computer zoomed in to 400%, and the smallest phone with letters of twice the size.
  for (const { letters, ...size } of [
    { width: 640, height: 360, letters: 16 },
    { width: 320, height: 256, letters: 16 },
    { width: 320, height: 568, letters: 32 },
  ]) {
    await page.setViewportSize(size);
    await browser.send('Page.setFontSizes', { fontSizes: { standard: letters } });
    await page.goto('/sign-in');
    await expect(page.getByRole('button', { name: 'Use a passkey' })).toBeVisible();
    const parts = [page.getByLabel('Your email address')];
    for (const name of ['Email me a code', 'Continue with Google', 'Use a passkey'])
      parts.push(page.getByRole('button', { name }));
    for (const part of parts) {
      await part.scrollIntoViewIfNeeded();
      await expect(part).toBeInViewport({ ratio: 0.99 });
    }
    const { width } = size;
    const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
    expect(await pageWidth()).toBe(width);

    await page.goto('/');
    for (const name of ['Sign in', 'Privacy']) {
      const link = page.getByRole('link', { name });
      await link.scrollIntoViewIfNeeded();
      await expect(link).toBeInViewport({ ratio: 0.99 });
    }
    expect(await pageWidth()).toBe(width);
  }
  await browser.send('Page.setFontSizes', { fontSizes: { standard: 16 } });
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeFocused();
});

test('signing in with a code', async ({ page }) => {
  await page.route('**/api/account/code', (route) => route.fulfill({ status: 204 }));
  let answer: object = { result: 'wrong', triesLeft: 4 };
  await page.route('**/api/account/code/check', (route) => route.fulfill({ json: answer }));
  await page.goto('/sign-in');
  await page.getByLabel('Your email address').fill('ona@example.com');
  await inspect(page, 'sign in');
  await press(page, 'Email me a code');
  await page.getByLabel('The six digits').fill('111111');
  await expect(page.getByRole('alert')).toBeVisible();
  await inspect(page, 'a wrong code');
  answer = { result: 'no-account', triesLeft: null };
  await page.getByLabel('The six digits').fill('222222');
  await expect(page.getByRole('heading', { name: 'Are you new here?' })).toBeVisible();
  await inspect(page, 'someone new');
});

test('the offer to sign in', async ({ page }) => {
  const account = {
    learner: null,
    waysToSignIn: [],
    hasJustSignedIn: false,
    isOfferDue: false,
    hasTwoSteps: false,
    hasRole: false,
    needsSecondStep: false,
    offered: ['google', 'email', 'passkey'],
  };
  await page.route('**/api/account', (route) => route.fulfill({ json: account }));
  // With an id from the server, this guest's account would be read again.
  await page.route('**/api/progress/**', (route) => route.abort());
  // The results don't wait for the account. Someone who is quicker than it goes on without the offer.
  const loaded = page.waitForResponse('**/api/account');
  await saveProgress(page, { partsDone: { 'raides-1': 2 } });
  await page.goto('/lesson/raides-1');
  await playLesson(page);
  await loaded;
  await press(page, 'Continue');
  await press(page, 'Continue');
  await expect(page.getByRole('heading', { name: 'Keep your progress' })).toBeVisible();
  await inspect(page, 'offer to sign in');
});

test('the path of every level, each in its own colour', async ({ page, isMobile }) => {
  for (const level of [1, 2, 3, 4, 5, 6, 7]) {
    await page.goto(`/learn/${level}`);
    await expect(page.getByRole('heading', { level: 1, name: `Level ${level}: ` })).toBeAttached();
    await inspect(page, `level ${level}`);
  }
  if (isMobile) {
    await page.goto('/learn/1');
    await press(page, 'Level 1');
    await expect(page.getByRole('menu')).toBeVisible();
    // While it's open, the page behind it is hidden from screen readers on purpose, and axe would call that empty.
    await inspect(page, 'level menu', '[role=menu]');
  }
});

test('the card of every kind of step', async ({ page }) => {
  await page.route('**/api/progress/**', (route) => route.abort());
  await saveProgress(page, {
    lessonsDone: {
      'raides-1': 1,
      'raides-p1': 1,
      'raides-2': 1,
      'raides-p2': 1,
      'labas-1': 1,
      'labas-p1': 1,
    },
    partsDone: { 'labas-b': 1 },
    goldAt: { 'raides-1': 1 },
  });
  await page.goto('/learn/1');
  for (const [step, buttons] of [
    ['Letters, new, gold', ['Practise again +5 XP']],
    ['Letters, practice, done', ['Practise again +5 XP', 'Go for gold +20 XP']],
    ['Letters, test', ['Take the test +20 XP']],
    [/^Start: .+, reminder, lesson 2 of 2$/, ['Start +10 XP', 'Hard, for gold +20 XP']],
    [/my name is…, test, locked$/, []],
    [/^Jump here\? /, ['Start +10 XP']],
  ] as const) {
    await page.getByRole('button', { name: step }).first().click();
    const card = page.getByRole('dialog');
    await expect(card).toBeVisible();
    expect(await card.getByRole('link').allInnerTexts()).toEqual(buttons);
    await inspect(page, `card of ${step}`);
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
  }
});

test('a step that turns to gold', async ({ page }) => {
  await page.route('**/api/progress/**', (route) => route.abort());
  await saveProgress(page, { partsDone: { 'raides-1': 2 } });
  await page.goto('/lesson/raides-1?hard=true');
  await playLesson(page);
  await expect(page.getByText('You turned this step to gold.')).toBeVisible();
  await inspect(page, 'golden results');
});

/** Words of a moment that don't fit on the screen. */
const cutOff = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-moment] p, [data-moment] [lang=lt]')]
      .filter((words) => {
        const range = document.createRange();
        range.selectNodeContents(words);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        const isGone = right < 0; // The sign that makes room for the next one.
        return !isGone && (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight);
      })
      .map((words) => words.textContent),
  );

test('the moments that fill the screen', async ({ page }) => {
  // They wait to be looked at, because the timer that ends them never does. Nothing else waits that long.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    const isMoment = (ms?: number) => !!ms && ms > 1200 && document.querySelector('[data-moment]');
    window.setTimeout = ((run: () => void, ms?: number) =>
      isMoment(ms) ? 0 : real(run, ms)) as typeof setTimeout;
  });
  const look = async (kind: string) => {
    const moment = page.locator(`[data-moment=${kind}]`);
    await expect(moment).toBeVisible();
    expect(await cutOff(page), kind).toEqual([]);
    await inspect(page, `moment: ${kind}`, '[data-moment]');
    await skipMoment(page);
  };
  await page.route('**/api/progress/**', (route) => route.abort());
  await saveProgress(page, { lessonsDone: { 'raides-1': 1, 'raides-p1': 1, 'raides-2': 1, 'raides-p2': 1 } });
  const continueTo = async (kind: string) => {
    await page.getByRole('button', { name: 'Continue' }).click();
    await look(kind);
  };
  const takeTest = async () => {
    await page.getByRole('button', { name: /^Start: Letters, test/ }).click();
    await page.getByRole('link', { name: /^Take the test/ }).click();
  };
  await page.goto('/learn/1');
  await takeTest();
  await look('hard');
  await answerWrongly(page);
  await continueTo('lost');
  await press(page, 'Quit lesson');
  await press(page, 'Leave');
  await takeTest();
  await skipMoment(page);
  const seen: string[] = [];
  await playLesson(page, async () => {
    const kind = await momentOn(page);
    if (!kind) return;
    seen.push(kind);
    await look(kind);
  });
  expect(seen).toEqual(['five', 'gold']);
  await expect(page.getByText('You turned this step to gold.')).toBeVisible();
  await press(page, 'Continue'); // Then the streak.
  await continueTo('section');
  await expect(page).toHaveURL('/learn/1');
});

test('what opens from the numbers at the top', async ({ page }) => {
  await page.goto('/learn/1');
  for (const number of [/^Streak: /, / XP today$/, / hearts$/]) {
    await page.getByRole('button', { name: number }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // Like the level menu, it hides the page behind it.
    await inspect(page, String(number), '[role=dialog]');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});

/** Lessons choose between some exercises at random. This makes every run choose the same ones. */
const alwaysTheSame = (page: Page) =>
  page.addInitScript(() => {
    let state = 1;
    Math.random = () => {
      state = (state * 48271) % 2147483647;
      return state / 2147483647;
    };
  });

/** Words to build a sentence from look different from options, but can have the same title. */
async function kindOf(page: Page) {
  const main = page.getByRole('main');
  const title = await main.getByRole('heading', { level: 1 }).innerText();
  const hasTiles = (await main.getByRole('group', { name: 'Words to use' }).count()) > 0;
  return title.replace(/“.+”/, '…') + (hasTiles ? ' (tiles)' : '');
}

/** What each lesson asks. If this changes, another lesson may be needed to see every kind. */
const exercises = {
  'raides-r': ['Match the pairs', 'What does it mean?', 'Which letter do you hear?', 'Which one is …?'],
  'labas-1': [
    'Say it in Lithuanian (tiles)',
    'Tap what you hear (tiles)',
    'Type it in Lithuanian',
    'Type what you hear',
    'What does it mean? (tiles)',
  ],
  'labas-p2': ['Choose the word', 'Tap what you hear (tiles)', 'Type it in Lithuanian', 'Type what you hear'],
  'valgykla-2': ['Choose the ending', 'What does it mean?', 'Which one is …?'],
};
for (const [lesson, kinds] of Object.entries(exercises))
  test(`the exercises of ${lesson}`, async ({ page, isMobile }) => {
    await alwaysTheSame(page);
    const met = new Set<string>();
    await page.goto(`/lesson/${lesson}`);
    await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
    while (await inLesson(page)) {
      const kind = await kindOf(page);
      const isNew = !met.has(kind);
      met.add(kind);
      if (isNew) await inspect(page, kind);
      await answer(page);
      // Computers show which keys to use before the answer. After it, both look the same.
      if (isNew && isMobile) await inspect(page, `${kind}, answered`);
      await press(page, 'Continue');
    }
    expect([...met].sort()).toEqual(kinds);
  });

// No word has its syllables yet, so one gets them here.
test('building a word, and its louder part', async ({ page, isMobile }) => {
  const word = '2w-sasiuvinis';
  await page.route(/\/api\/course/, async (route) => {
    const answer = await route.fetch();
    const withSyllables = JSON.parse(await answer.text(), (_, each) => {
      if (each?.id === 'klase-1') return { ...each, itemIds: [word] };
      const syllables = { parts: ['są', 'siu', 'vi', 'nis'], louder: 0 };
      return each?.id === word && each.kind ? { ...each, syllables } : each;
    });
    await route.fulfill({ response: answer, json: withSyllables });
  });
  await saveProgress(page, { items: { [word]: { strength: 1, dueAt: 1 } } });
  await page.goto('/lesson/klase-1');
  await expect(page.getByRole('heading', { name: 'Build the word' })).toBeVisible();
  await inspect(page, 'build the word');
  const parts = page.getByRole('group', { name: 'Parts to use' }).getByRole('button');
  for (let n = 0; n < 4; n++) await parts.first().click();
  await inspect(page, 'build the word, full');
  await press(page, 'Check');
  if (isMobile) await inspect(page, 'build the word, answered');
  await page.goto(`/words/${word}`);
  await expect(page.getByText('The filled part is louder.')).toBeVisible();
  await inspect(page, 'a word with its syllables');
});

const gerti: Table = {
  kind: 'table',
  id: 't-gerti',
  lt: 'gerti',
  en: 'to drink',
  form: 'present',
  forms: ['geriu', 'geri', 'geria', 'geriame', 'geriate'],
  decoys: ['gerk', 'gėrė'],
};

const suniMatoKate: Pair = {
  kind: 'pair',
  id: 'r-suni',
  lt: 'Šunį mato katė.',
  en: 'The cat sees the dog.',
  swapped: 'The dog sees the cat.',
  question: 'Who sees whom?',
  who: 'w-kate',
  whom: 'w-suo',
  tip: 'The accusative, šunį, says whom. The order of the words doesn’t change that.',
  form: 'accusative',
};

const puseKeturiu: SaidNumber = {
  kind: 'number',
  id: 'n-puse',
  lt: 'Pusė keturių.',
  en: 'Half past three.',
  shows: '3:30',
  decoys: ['4:30', '4:00', '3:00'],
  question: 'What time is it?',
  tip: 'It says that half of the fourth hour has gone.',
};
const penkiolika: SaidNumber = {
  ...puseKeturiu,
  id: 'n-penkiolika',
  lt: 'Penkiolika eurų.',
  en: 'Fifteen euros.',
  shows: '15 €',
  decoys: ['5 €', '50 €', '55 €'],
  question: 'How much is it?',
  tip: 'Numbers from 11 to 19 end in -lika.',
};

/** The learner knows the answer to the next exercise, also of a new kind. */
async function answerNext(page: Page) {
  await press(page, 'Continue');
  const goingOver = page.getByText('Let’s go over');
  await expect(page.getByRole('button', { name: 'Check' }).or(goingOver)).toBeVisible();
  if (await goingOver.isVisible()) await press(page, 'Continue');
  await answer(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await expect(page.getByText('Not quite')).toHaveCount(0);
}

// Nobody has written lines like these yet, so the course gets them here, in place of two drills.
test('a table to fill in, and in the notes, and who sees whom', async ({ page, isMobile }) => {
  teach(gerti);
  teach(suniMatoKate);
  await page.route(/\/api\/course/, async (route) => {
    const answer = await route.fetch();
    const text = (await answer.text())
      .replaceAll('"d-cukraus"', '"t-gerti"')
      .replaceAll('"d-maiselio"', '"r-suni"');
    const swapped = JSON.parse(text, (_, each) => {
      if (each?.id === 'parduotuve-1') return { ...each, itemIds: [gerti.id] };
      if (each?.id === 'parduotuve-2') return { ...each, itemIds: [suniMatoKate.id] };
      if (each?.id === 'd-pienu') return { ...each, syllables: { parts: ['pie', 'nu'], louder: 0 } };
      return [gerti, suniMatoKate].find(({ id }) => id === each?.id) ?? each;
    });
    await route.fulfill({ response: answer, json: swapped });
  });
  await page.goto('/lesson/parduotuve-1');
  await expect(page.getByRole('heading', { name: 'Fill in the table' })).toBeVisible();
  await inspect(page, 'fill in the table');
  const tiles = page.getByRole('group', { name: 'Words to use' }).getByRole('button');
  for (let n = 0; n < 3; n++) await tiles.first().click();
  await inspect(page, 'fill in the table, full');
  await press(page, 'Check');
  if (isMobile) await inspect(page, 'fill in the table, answered');
  await answerNext(page);

  await page.goto('/lesson/parduotuve-2');
  await expect(page.getByRole('heading', { name: 'Who sees whom?' })).toBeVisible();
  await inspect(page, 'who sees whom');
  await answerWrongly(page);
  await inspect(page, 'who sees whom, answered');
  await answerNext(page);

  await page.goto('/topic/parduotuve');
  await expect(page.getByRole('heading', { name: 'gerti, to drink' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Same letters, another stress' })).toBeVisible();
  await inspect(page, 'notes with a table');

  await page.emulateMedia({ forcedColors: 'active' });
  const fillingOf = (part: string) =>
    page
      .locator('[aria-hidden=true] > span', { hasText: new RegExp(`^${part}$`) })
      .first()
      .evaluate((one) => getComputedStyle(one).backgroundColor);
  expect(await fillingOf('pie')).not.toBe(await fillingOf('nu'));
});

test('a price and a time', async ({ page }) => {
  const hashes = ['a'.repeat(64), 'b'.repeat(64)];
  teach(penkiolika, hashes[0]);
  teach(puseKeturiu, hashes[1]);
  await page.route(/\/api\/course/, async (route) => {
    const answer = await route.fetch();
    const text = (await answer.text())
      .replaceAll('"2d-desimt-euru"', '"n-penkiolika"')
      .replaceAll('"2d-trys-eurai"', '"n-puse"');
    const swapped = JSON.parse(text, (_, each) => {
      if (each?.id === 'parduotuve-1') return { ...each, itemIds: [penkiolika.id] };
      if (each?.id === 'parduotuve-2') return { ...each, itemIds: [puseKeturiu.id] };
      return [penkiolika, puseKeturiu].find(({ id }) => id === each?.id) ?? each;
    });
    await route.fulfill({ response: answer, json: swapped });
  });
  await page.route('**/api/recordings', async (route) => {
    const answer = await route.fetch();
    const [one] = await answer.json();
    const said = ['penkiolika eurų', 'pusė keturių'].map((text, i) => ({ ...one, text, hash: hashes[i] }));
    await route.fulfill({ response: answer, json: [one, ...said] });
  });
  await page.goto('/lesson/parduotuve-1');
  await expect(page.getByRole('heading', { name: 'How much is it?' })).toBeVisible();
  await inspect(page, 'how much is it?');
  await answerWrongly(page);
  await inspect(page, 'how much is it?, answered');
  await answerNext(page);

  await page.goto('/lesson/parduotuve-2');
  await expect(page.getByRole('heading', { name: 'What time is it?' })).toBeVisible();
  await inspect(page, 'what time is it?');
  await press(page, 'Can’t listen now');
  await press(page, 'Continue');
  await expect(page.getByText(puseKeturiu.lt)).toBeVisible();
  await inspect(page, 'a time to read');
  await answer(page);
  await expect(page.getByText('Not quite')).toHaveCount(0);
  await inspect(page, 'what time is it?, answered');
});

/** The same as for the other exercises, in app.spec.ts: everything is in view in Safari on a usual iPhone. */
async function expectToFitAnIPhone(page: Page) {
  const usual = page.viewportSize();
  await page.setViewportSize(devices['iPhone 15'].viewport);
  const hidden = () => page.getByRole('main').evaluate((main) => main.scrollHeight - main.clientHeight);
  await expect.poll(hidden).toBe(0);
  if (usual) await page.setViewportSize(usual);
}

const atTheCafe: Talk = {
  kind: 'talk',
  id: 't-kavineje',
  lt: 'Ko norėtumėte? Norėčiau arbatos. Su pienu ar be pieno? Be pieno, prašau.',
  en: 'At the café',
  people: [
    { name: 'The waiter', voice: 'zilvinas' },
    { name: 'Ona', voice: 'rima' },
  ],
  turns: [
    { who: 'The waiter', lt: 'Ko norėtumėte?', en: 'What would you like?' },
    { who: 'Ona', lt: 'Norėčiau arbatos.', en: 'I’d like some tea.' },
    { who: 'The waiter', lt: 'Su pienu ar be pieno?', en: 'With milk or without milk?' },
    { who: 'Ona', lt: 'Be pieno, prašau.', en: 'Without milk, please.' },
  ],
  questions: [
    {
      question: 'What does Ona want?',
      answer: 'Tea without milk',
      wrong: ['Tea with milk', 'Coffee without milk'],
      replyTo: null,
    },
    {
      question: 'What does Ona say?',
      answer: 'Be pieno, prašau.',
      wrong: ['Štai jūsų sąskaita.', 'Ko norėtumėte?'],
      replyTo: 3,
    },
  ],
};

test('a talk to read along, and one to reply to', async ({ page, isMobile }) => {
  teach(atTheCafe);
  await page.route(/\/api\/course/, async (route) => {
    const answer = await route.fetch();
    const text = (await answer.text()).replaceAll('"2d-desimt-euru"', '"t-kavineje"');
    const swapped = JSON.parse(text, (_, each) => {
      if (['parduotuve-p1', 'parduotuve-r'].includes(each?.id)) return { ...each, itemIds: [atTheCafe.id] };
      return each?.id === atTheCafe.id ? atTheCafe : each;
    });
    await route.fulfill({ response: answer, json: swapped });
  });
  await page.route('**/api/recordings/talks', (route) =>
    route.fulfill({
      json: [
        { text: 'ko norėtumėte', voice: 'zilvinas', hash: 'c'.repeat(64) },
        { text: 'norėčiau arbatos', voice: 'rima', hash: 'd'.repeat(64) },
        { text: 'su pienu ar be pieno', voice: 'zilvinas', hash: 'e'.repeat(64) },
        { text: 'be pieno prašau', voice: 'rima', hash: 'f'.repeat(64) },
      ],
    }),
  );
  await page.goto('/lesson/parduotuve-p1');
  await expect(page.getByRole('heading', { name: 'What does Ona want?' })).toBeVisible();
  await inspect(page, 'a talk');
  if (isMobile) await expectToFitAnIPhone(page);
  await answerWrongly(page);
  await expect(page.getByText('I’d like some tea.')).toBeVisible();
  await inspect(page, 'a talk, answered');
  await answerNext(page);

  await page.goto('/lesson/parduotuve-r');
  await expect(page.getByRole('heading', { name: 'What does Ona say?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Listen to The waiter' })).toHaveCount(2);
  await inspect(page, 'a reply');
  if (isMobile) await expectToFitAnIPhone(page);
  // On the smallest phone, the talk has to scroll to it.
  const usual = page.viewportSize();
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await answerWrongly(page);
  await expect(page.getByRole('button', { name: /^Be pieno, prašau/ })).toBeInViewport({ ratio: 1 });
  if (isMobile && usual) await page.setViewportSize(usual);
  await inspect(page, 'a reply, answered');
  await press(page, 'Continue');
  await press(page, 'Continue');
  await press(page, 'Can’t listen now');
  await press(page, 'Continue');
  await expect(page.getByText('Su pienu ar be pieno?')).toBeVisible();
  await inspect(page, 'a reply, in writing');
  await answer(page);
  await expect(page.getByText('Not quite')).toHaveCount(0);
});

test('a wrong answer, a report, leaving a lesson, and going over what was missed', async ({ page }) => {
  await page.goto('/lesson/raides-1');
  await answerWrongly(page);
  await inspect(page, 'wrong answer');
  await press(page, 'Report a mistake');
  await press(page, 'The English has a mistake');
  await inspect(page, 'what is wrong?');
  await press(page, 'Send');
  await expect(page.getByRole('dialog', { name: 'Thank you' })).toBeVisible();
  await inspect(page, 'thank you');
  await press(page, 'Go on');
  await press(page, 'Quit lesson');
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toBeVisible();
  await inspect(page, 'quit?');
  await page.keyboard.press('Escape');
  await press(page, 'Continue');
  const goingOver = page.getByText('Let’s go over');
  while (!(await goingOver.isVisible())) {
    await answer(page);
    await press(page, 'Continue');
  }
  await inspect(page, 'going over mistakes');
});

/** @returns The title of the page that comes then. */
async function loseAllHearts(page: Page) {
  await page.goto('/lesson/raides-1');
  const title = page.getByRole('heading', { name: 'Out of hearts' });
  while (!(await title.isVisible())) {
    await answerWrongly(page);
    await press(page, 'Continue');
  }
  return title;
}

test('out of hearts', async ({ page }) => {
  await loseAllHearts(page);
  await inspect(page, 'out of hearts');
});

test('out of hearts in a very low window, the title has the focus and is in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 200 });
  const title = await loseAllHearts(page);
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport({ ratio: 0.99 });
});
