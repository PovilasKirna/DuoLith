import { devices, expect, type Locator, type Page, type Request, test } from '@playwright/test';
import { answer, answerWrongly, inLesson, listen, momentOn, playLesson, skipMoment } from './learner';

let problems: string[];
test.beforeEach(async ({ page, baseURL }) => {
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('response', (response) => {
    if (response.url().startsWith(baseURL ?? '') && response.status() >= 400)
      problems.push(`${response.status()} ${response.url()}`);
  });
  await listen(page);
});
test.afterEach(() => expect(problems).toEqual([]));

/** Presses a button, and leaves out the moment that can come after it. */
async function press(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name }).click();
  await skipMoment(page);
}

async function firstVisit(page: Page, start: 'Start from zero' | 'I know some already') {
  await page.goto('/');
  await page.getByRole('link', { name: start }).click();
  await press(page, 'Just curious');
  await press(page, 'Continue');
  await press(page, /^Regular/);
  await press(page, 'Continue');
}

test('a new learner finishes the first lesson and keeps their progress', async ({ page }) => {
  const clip = page.waitForResponse((response) => /\/recordings\/.+\.mp3$/.test(response.url()));
  await firstVisit(page, 'Start from zero');
  await expect(page).toHaveURL('/lesson/raides-1');
  const met = await playLesson(page);
  expect(new Set(met).size).toBeGreaterThan(2);
  expect((await clip).ok()).toBe(true);

  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await press(page, 'Continue');
  await expect(page.getByRole('heading', { name: '1 day streak' })).toBeVisible();
  await press(page, 'Continue');
  await expect(page).toHaveURL('/learn/1');
  const next = page.getByRole('button', { name: 'Start: Letters, new, lesson 2 of 3' });
  await expect(next).toBeVisible();
  await page.reload();
  await expect(next).toBeVisible();
});

test('someone tries an exercise on the front page before anything else', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await page.goto('/');
  const exercise = page.getByRole('region', { name: 'Try one' });
  await exercise.getByRole('button', { name: 'umi' }).click();
  await expect(exercise.getByText('Not quite.')).toBeVisible();
  await exercise.getByRole('button', { name: 'Listen' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.heard);
  // The page is there at once because it doesn't wait for the course.
  expect(asked.filter((path) => path.startsWith('/api/course'))).toEqual([]);
});

test.describe('for someone who wants less movement', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('nothing on the front page shakes or grows', async ({ page }) => {
    await page.goto('/');
    // A jump to another place is one change. Something that moves is somewhere else in every frame.
    const places = await page.evaluateHandle(() => {
      const seen = new Map<Element, Set<string>>();
      const look = () => {
        for (const part of document.querySelectorAll('main div, main button span'))
          seen.set(part, (seen.get(part) ?? new Set()).add(getComputedStyle(part).transform));
        requestAnimationFrame(look);
      };
      look();
      return seen;
    });
    const exercise = page.getByRole('region', { name: 'Try one' });
    await exercise.getByRole('button', { name: 'umi' }).click();
    await exercise.getByRole('button', { name: 'Listen' }).click();
    await page.waitForFunction(() => document.documentElement.dataset.heard);
    await page.waitForTimeout(400); // A shake would be over by then.
    const most = await places.evaluate((seen) => Math.max(...[...seen.values()].map(({ size }) => size)));
    expect(most).toBeLessThan(3);
  });
});

test('the front page can be read without JavaScript, and its links work', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL ?? '' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Learn Lithuanian');
  await expect(page.locator('noscript p')).toBeVisible();
  await page.getByRole('link', { name: 'Start from zero' }).click();
  await expect(page).toHaveURL('/welcome');
  await context.close();
});

test('a guide is found from the front page, and leads to the first lesson', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Find more guides' }).click();
  await expect(page).toHaveTitle('Guides to Lithuanian | Gandrius');
  // On the magnifying glass, which must not keep the tap to itself.
  await page.getByRole('searchbox').click({ position: { x: 30, y: 30 } });
  await page.keyboard.type('genitive');
  await page.getByRole('link', { name: 'The seven cases' }).click();
  await expect(page).toHaveTitle('The seven Lithuanian cases | Gandrius');
  await page.getByRole('button', { name: /^kava/ }).click();
  await expect(page.getByRole('cell', { name: 'kavomis' })).toBeVisible();
  await page.getByRole('link', { name: 'Start the first lesson' }).click();
  await expect(page.getByRole('button', { name: 'Just curious' })).toBeVisible();
});

test('a learner comes back to their path, also when the browser forgot them', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  await expect(page).toHaveURL('/lesson/raides-1');
  const waiting = () =>
    page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('gandrius-event-')).length);
  await expect.poll(waiting).toBe(0);
  await page.goto('/');
  await expect(page).toHaveURL('/learn/1');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/');
  await expect(page).toHaveURL('/learn/1');
});

test('a learner finishes a step, and turns it to gold', async ({ page }) => {
  test.slow();
  const open = async (step: string, button: string) => {
    await press(page, step);
    await page.getByRole('link', { name: button }).click();
  };
  const results = async (text: string) => {
    await expect(page.getByText(text)).toBeVisible();
    await press(page, 'Continue');
  };
  await firstVisit(page, 'Start from zero');
  await playLesson(page);
  await results('Lesson 1 of 3 is done.');
  await press(page, 'Continue');
  await open('Start: Letters, new, lesson 2 of 3', 'Start +10 XP');
  await playLesson(page);
  await results('Lesson 2 of 3 is done.');
  await open('Start: Letters, new, lesson 3 of 3', 'Start +10 XP');
  await playLesson(page);
  await results('This step is done.');
  await press(page, 'Not now'); // They don't sign in.

  // With one mistake, the lesson goes on and the step stays green.
  // Each moment comes by itself and goes by itself.
  const moment = (kind: string) => page.locator(`[data-moment=${kind}]`);
  const goOn = page.getByRole('button', { name: 'Continue' });
  await page.goto('/words');
  await page.getByRole('link', { name: 'Learn', exact: true }).first().click();
  await open('Letters, new, done', 'Go for gold +20 XP');
  await expect(moment('hard')).toBeVisible();
  await page.goBack();
  await expect(moment('hard')).toBeHidden();
  await page.waitForTimeout(2000); // Longer than it would have been.
  await expect(page).toHaveURL('/words');
  await page.goForward();
  await open('Letters, new, done', 'Go for gold +20 XP');
  await expect(moment('hard')).toBeVisible();
  await expect(moment('hard')).toBeHidden();
  await expect(page).toHaveURL('/lesson/raides-1?hard=true');
  await answerWrongly(page);
  await expect(page.getByText('Gold is gone this time.')).toBeVisible();
  await goOn.click();
  await expect(moment('lost')).toBeVisible();
  await expect(goOn).toBeHidden(); // The next exercise, behind it.
  await expect(moment('lost')).toBeHidden();
  while (await inLesson(page)) {
    if (!(await page.getByText('Let’s go over').isVisible())) await answer(page);
    await press(page, 'Continue');
  }
  await results('Go for gold any time.');

  await open('Letters, new, done', 'Go for gold +20 XP');
  await skipMoment(page);
  const seen: string[] = [];
  await playLesson(page, async () => {
    const kind = await momentOn(page);
    if (!kind) return;
    seen.push(kind);
    await expect(moment(kind)).toHaveCount(0);
  });
  expect(seen).toEqual(['five', 'gold']);
  await results('You turned this step to gold.');
  const golden = page.getByRole('button', { name: 'Letters, new, gold' });
  await expect(golden).toBeVisible();
  await page.reload();
  await expect(golden).toBeVisible();
});

test('a learner reports a line and goes on with the lesson', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  await answerWrongly(page);
  await press(page, 'Report a mistake');
  await press(page, 'My answer should be right');
  const saved = page.waitForResponse('**/api/reports');
  await press(page, 'Send');
  expect((await saved).status()).toBe(204);
  await expect(page.getByRole('dialog', { name: 'Thank you' })).toBeVisible();
  await press(page, 'Go on');
  await press(page, 'Continue');
  await expect(page.getByRole('button', { name: 'Check' })).toBeVisible();
});

test('a learnt word has a page with its forms, and can be practised', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await page.goto('/words');
  await page.getByRole('link', { name: /^katė/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'katė' })).toBeVisible();
  await expect(page.getByRole('row', { name: 'Genitive katės kačių' })).toBeVisible();
  await expect(page.getByText(/^Back (later today|tomorrow|in)/)).toBeVisible();
  await page.getByRole('link', { name: 'Practise this word' }).click();
  await playLesson(page);
  await expect(page).toHaveURL('/words/w-kate/practice');
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
});

test('a learner sees how the genitive is doing, and practises it', async ({ page }) => {
  await page.addInitScript(() => {
    const known = { strength: 4, dueAt: Date.now() + 1e8 };
    const items = Object.fromEntries(
      ['d-cukraus', 'c-citrinos', '2d-neturiu-brolio', '1d-prie-lovos', '3d-neturiu-klausimas'].map((id) => [
        id,
        known,
      ]),
    );
    localStorage['gandrius-progress'] ??= JSON.stringify({ version: 1, updatedAt: 1, items });
  });
  await page.goto('/practise');
  await page.getByRole('link', { name: /^Your endings/ }).click();
  await page.getByRole('link', { name: /Genitive.*0 of 5/ }).click();
  await expect(page.getByRole('heading', { name: 'When you use it' })).toBeVisible();
  await page.getByRole('link', { name: 'Practise the genitive' }).click();
  await expect(page).toHaveURL('/endings/genitive/practice');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await press(page, 'Continue');
  await page.goto('/endings/genitive');
  await expect(page.getByText('5 of your 5 lines are strong.')).toBeVisible();
});

test('a learner turns over cards with their words, and one they didn’t know comes back', async ({ page }) => {
  await page.addInitScript(() => {
    const known = { strength: 2, dueAt: Date.now() + 1e8 };
    const items = Object.fromEntries(['w-kate', 'w-suo', '1w-ranka'].map((id) => [id, known]));
    localStorage['gandrius-progress'] ??= JSON.stringify({ version: 1, updatedAt: 1, items });
  });
  await page.goto('/practise');
  await page.getByRole('link', { name: /^Cards.*3 words$/ }).click();
  await expect(page.getByText('1 of 3')).toBeVisible();
  const missed = await page.getByRole('heading', { level: 1 }).innerText();
  for (const judged of ['Not yet', 'I knew it', 'I knew it']) {
    await press(page, 'Turn it over');
    await press(page, judged);
  }
  await expect(page.getByRole('heading', { name: /the one you missed/ })).toBeVisible();
  await press(page, 'Continue');
  // The keys do the same.
  await expect(page.getByRole('heading', { level: 1, name: missed })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.press('2');
  await expect(page.getByRole('heading', { name: 'Šaunu!' })).toBeVisible();
  await press(page, 'Continue');
  await press(page, 'Continue');
  await expect(page).toHaveURL('/practise');
});

test('the page of a word shows what someone answered wrong', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  const missed = page.waitForRequest((request) => !!missedWord(request));
  await answerWrongly(page);
  await press(page, 'Continue');
  await playLesson(page, async () => {
    await skipMoment(page);
    if (await page.getByText('Let’s go over').isVisible()) await press(page, 'Continue');
  });
  const word = missedWord(await missed);
  await page.goto(`/words/${word}`);
  await expect(page.getByRole('heading', { name: 'Where you missed it' })).toBeVisible();
  await expect(page.getByText(/^You (picked|wrote) .+ today\./)).toBeVisible();
});

/** The first word that these events say was answered wrong. */
function missedWord(request: Request): string | undefined {
  if (!request.url().endsWith('/api/progress/events')) return;
  const { events } = request.postDataJSON() as { events: { itemId?: string; isRight?: boolean }[] };
  return events.find(({ itemId, isRight }) => isRight === false && itemId?.startsWith('w-'))?.itemId;
}

test('a refresh goes on with the lesson, and counts it once', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  await expect(page).toHaveURL('/lesson/raides-1');
  const share = () =>
    page.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow');
  await answer(page);
  await press(page, 'Continue');
  const done = await share();
  expect(Number(done)).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(share).toBe(done);

  // The last answer is checked, but the learner hasn't gone on yet.
  while ((await share()) !== '100') {
    await answer(page);
    if ((await share()) !== '100') await press(page, 'Continue');
  }
  await page.reload();
  const results = page.getByRole('heading', { name: 'Puiku!' });
  await expect(results).toBeVisible();
  const xp = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage['gandrius-progress']).xpByDay));
  const earned = await xp();
  await page.reload();
  await expect(results).toBeVisible();
  expect(await xp()).toBe(earned);

  await press(page, 'Continue');
  await press(page, 'Continue');
  await expect(page).toHaveURL('/learn/1');
  await page.goto('/lesson/raides-1');
  await expect.poll(share).toBe('0');
});

test('a browser that lost its storage gets the progress back', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  const waiting = () =>
    page.evaluate(
      () => Object.keys(localStorage).filter((name) => name.startsWith('gandrius-event-')).length,
    );
  await expect.poll(waiting).toBe(0);

  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto('/');
  await expect(page).toHaveURL('/learn/1');
  await expect(page.getByRole('button', { name: 'Start: Letters, new, lesson 2 of 3' })).toBeVisible();
  await expect.poll(waiting).toBe(0);
});

test('a code from an email only works when it is right', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The API sends one visitor only 30 codes a day.');
  await page.goto('/sign-in');
  await page.getByLabel('Your email address').fill(`${crypto.randomUUID()}@example.com`);
  await press(page, 'Email me a code');
  const problem = page.getByRole('alert');
  for (const digits of ['000000', '111111']) {
    await page.getByLabel('The six digits').fill(digits);
    await expect(problem.or(page.getByText('Are you new here?'))).toBeVisible();
    if (await problem.isVisible()) break;
    // By chance, it was the code. Then the other one isn't, and the page asks for it again.
    await page.reload();
  }
  await expect(problem).toContainText('That’s not the code');
});

test('the account is on the page from its first moment', async ({ page }) => {
  await page.route('**/api/account', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });
  // Notes what the settings show when their heading first appears.
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (document.querySelector('h1')?.textContent !== 'Settings') return;
      observer.disconnect();
      document.documentElement.dataset.first = document.body.innerText;
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/settings');
  await expect(page.locator('html')).toHaveAttribute('data-first', /Keep your progress/);
});

test('a lesson that has started can be finished without a connection', async ({ page, context }) => {
  await firstVisit(page, 'Start from zero');
  await expect(page.getByRole('progressbar', { name: 'Lesson progress' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await press(page, 'Continue');
  await press(page, 'Continue');
  expect(problems).toEqual([]);

  // Another step can't start, until the connection is back.
  await press(page, /^Jump here\?/);
  await page.getByRole('link', { name: 'Start +10 XP' }).click();
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
  await context.setOffline(false);
  await press(page, 'Try again');
  await expect(page.getByRole('progressbar', { name: 'Lesson progress' })).toBeVisible();
  // Only the request that failed is reported.
  problems = problems.filter((problem) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(problem));
});

test('out of hearts, a practice wins one back and the lesson goes on', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  const outOfHearts = page.getByRole('heading', { name: 'Out of hearts' });
  for (let n = 0; n < 12 && !(await outOfHearts.isVisible()); n++) {
    await answerWrongly(page);
    await press(page, 'Continue');
    // Missed lines come back after a break.
    if (!(await outOfHearts.isVisible()) && (await page.getByText('Let’s go over').isVisible()))
      await press(page, 'Continue');
  }
  await expect(outOfHearts).toBeVisible();
  await press(page, 'Practise for a heart');
  await answer(page);
  await press(page, 'Continue');
  // A refresh goes on with the practice, and later with the lesson that waits for it.
  const share = () =>
    page.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow');
  const done = await share();
  expect(Number(done)).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(share).toBe(done);
  await playLesson(page);
  await expect(page.getByText('You have 1 heart.')).toBeVisible();
  await press(page, 'Continue');
  if (await page.getByRole('heading', { name: 'day streak' }).isVisible()) await press(page, 'Continue');
  await expect(page.getByText('heart left')).toBeAttached();
  expect(await inLesson(page)).toBe(true);
});

/** Counts the answers of the placement test that the server has taken. */
function watchPlacementAnswers(page: Page) {
  let count = 0;
  page.on('response', (response) => {
    if (!response.ok() || !response.url().endsWith('/api/progress/events')) return;
    const { events }: { events: { kind: string; given?: string }[] } = response.request().postDataJSON();
    count += events.filter(({ kind, given }) => kind === 'placement' && given).length;
  });
  return () => count;
}

test('the placement test finds a level to start at, and its answers are saved', async ({ page }) => {
  const saved = watchPlacementAnswers(page);
  await firstVisit(page, 'I know some already');
  await press(page, 'Start the test');
  for (let n = 0; n < 5; n++) {
    await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
    // Two right answers pass each of the first two levels.
    if (n < 4) await answer(page);
    else await answerWrongly(page);
    await press(page, 'Continue');
  }
  await answerWrongly(page);
  await press(page, 'Continue');
  await expect(page.getByRole('heading', { name: 'You start at level 3' })).toBeVisible();
  // Saved as soon as the test is over, not only when the page closes.
  await expect.poll(saved).toBe(6);
  await press(page, 'Look around first');
  await expect(page).toHaveURL('/learn/3');
  await page.goto('/');
  await expect(page).toHaveURL('/learn/3');
});

test('leaving the placement test early saves what was answered', async ({ page }) => {
  const saved = watchPlacementAnswers(page);
  await firstVisit(page, 'I know some already');
  await press(page, 'Start the test');
  // Otherwise the answer could still go along with those of the first visit.
  const waiting = () =>
    page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('gandrius-event-')).length);
  await expect.poll(waiting).toBe(0);
  await answer(page);
  await press(page, 'Quit lesson');
  await press(page, 'Leave');
  await expect(page).toHaveURL('/learn/1');
  await expect.poll(saved).toBe(1);
});

test('practice after a lesson asks for what was learnt, and listening is typed as heard', async ({
  page,
}) => {
  await firstVisit(page, 'Start from zero');
  await page.goto('/lesson/labas-1');
  await playLesson(page);
  await page.goto('/practise');
  await page.getByRole('link', { name: /^Listening/ }).click();
  const met = await playLesson(page);
  expect(new Set(met)).toEqual(new Set(['Type what you hear']));
  await press(page, 'Continue');
  await expect(page).toHaveURL('/practise');
});

test('the hill of the small house goes on next to the exercise, and never ends in the sky', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: isMobile ? 390 : 1000, height: 900 });
  await page.goto('/');
  const isGround = await page.getByRole('region', { name: 'Try one' }).evaluate((exercise) => {
    const top = exercise.lastElementChild?.getBoundingClientRect().top ?? 0;
    const shapes = [...exercise.querySelectorAll<SVGGeometryElement>('svg path')];
    return [5, 50, 100].map((down) =>
      shapes.some((shape) => {
        const point = new DOMPoint(innerWidth - 2, top + down);
        return shape.isPointInFill(point.matrixTransform(shape.getScreenCTM()?.inverse()));
      }),
    );
  });
  expect(isGround).toEqual([true, true, true]);
});

test('every address works when opened directly', async ({ page }) => {
  await firstVisit(page, 'Start from zero');
  for (const [path, heading] of [
    ['/learn/3', /^Level 3: /],
    ['/topic/raides', 'Raidės'],
    ['/practise', 'Practise'],
    ['/settings', 'Settings'],
    ['/privacy', 'What we save'],
    ['/terms', 'Terms of use'],
    ['/words', 'My words'],
    ['/nowhere', 'Page not found'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeAttached();
  }
});

test('the way back from a page to read is beside the text, and above it on a phone', async ({
  page,
  isMobile,
}) => {
  for (const path of ['/privacy', '/terms']) {
    await page.goto(path);
    const back = page.getByRole('button', { name: 'Back' });
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toBeVisible();
    const [button, words] = [await back.boundingBox(), await title.boundingBox()];
    if (!button || !words) throw new Error('Nothing to measure');
    if (isMobile) expect(button.y + button.height).toBeLessThanOrEqual(words.y);
    else {
      expect(button.x + button.width).toBeLessThanOrEqual(words.x);
      await expect(back.getByText('Back')).toBeVisible();
      await page.getByRole('heading', { name: 'Who we are' }).scrollIntoViewIfNeeded();
      await expect(back).toBeInViewport();
    }
  }
});

test('on a home screen, every page belongs to the app', async ({ page }) => {
  const browser = await page.context().newCDPSession(page);
  for (const path of ['/', '/guides/cases', '/learn/1', '/settings']) {
    await page.goto(path);
    const { data, errors } = await browser.send('Page.getAppManifest');
    expect(errors, path).toEqual([]);
    const { scope, start_url, display, icons } = JSON.parse(data ?? '{}');
    expect({ scope, start_url, display }, path).toEqual({
      scope: '/',
      start_url: '/',
      display: 'standalone',
    });
    for (const { src } of icons)
      expect((await page.request.get(src)).headers()['content-type'], src).toBe('image/png');
  }
});

/** What scrolls on a phone. */
const scroller = (page: Page) => page.locator('[data-scroll-restoration-id=page]');

test('only what is between the bars scrolls on a phone, and Back returns to the same place', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'A wide screen scrolls as a whole');
  await firstVisit(page, 'Start from zero');
  await page.goto('/learn/1');
  const tabs = page.getByRole('navigation', { name: 'Main' });
  const box = async (part: Locator) => {
    const found = await part.boundingBox();
    if (!found) throw new Error('Nothing to measure');
    return { top: found.y, bottom: found.y + found.height };
  };
  const scrollTop = () => scroller(page).evaluate((part) => part.scrollTop);
  const before = [await box(page.locator('header')), await box(tabs)];
  const area = await box(scroller(page));
  expect(area.top).toBeCloseTo(before[0]?.bottom ?? 0, 0);
  expect(area.bottom).toBeCloseTo(before[1]?.top ?? 0, 0);

  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 500);
  await expect.poll(scrollTop).toBe(500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect([await box(page.locator('header')), await box(tabs)]).toEqual(before);

  // Another tab starts at its top.
  await page.setViewportSize({ width: 412, height: 500 });
  await tabs.getByRole('link', { name: 'Practise' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Practise' })).toBeVisible();
  await expect.poll(scrollTop).toBe(0);
  // Away from the tab, because the bar doesn't scroll.
  await page.mouse.move(200, 200);
  await page.mouse.wheel(0, 120);
  await expect.poll(scrollTop).toBe(120);
  await tabs.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect.poll(scrollTop).toBe(0);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Practise' })).toBeVisible();
  await expect.poll(scrollTop).toBe(120);
});

test('the page behind the level menu stays still, and scrolls again on the chosen level', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Wide screens list the levels at the side');
  await firstVisit(page, 'Start from zero');
  await page.goto('/learn/1');
  const finger = await page.context().newCDPSession(page);
  const swipeUp = async () => {
    for (let y = 600; y > 200; y -= 40)
      await finger.send('Input.dispatchTouchEvent', {
        type: y === 600 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: 200, y }],
      });
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const scrolled = () => scroller(page).evaluate((part) => part.scrollTop);
  await press(page, 'Level 1');
  await expect(page.getByRole('menu')).toBeVisible();
  const before = await scrolled();
  await swipeUp();
  expect(await scrolled()).toBe(before);

  await page.getByRole('menuitem', { name: /Everyday Lithuanian/ }).click();
  await expect(page).toHaveURL('/learn/2');
  await expect(page.getByRole('menu')).toHaveCount(0);
  const start = await scrolled();
  await swipeUp();
  await expect.poll(scrolled).toBeGreaterThan(start);
});

test('phones answer taps with a vibration, unless it is turned off', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Computers have nothing to vibrate');
  await page.addInitScript(() => {
    const felt: unknown[] = [];
    Object.assign(window, { felt });
    Navigator.prototype.vibrate = (pattern) => felt.push(pattern) > 0;
  });
  const felt = () => page.evaluate(() => (window as unknown as { felt: unknown[] }).felt.length);
  await page.goto('/lesson/raides-1');
  await answer(page);
  await expect.poll(felt).toBe(2); // The option, and then right.

  await page.goto('/settings');
  await page.getByRole('switch', { name: 'Vibration' }).click();
  await page.goto('/lesson/raides-1');
  await answer(page);
  expect(await felt()).toBe(0);
});

test('the last level can be reached in a low window, with a mouse and with the keyboard', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'A finger scrolls the same area');
  await page.setViewportSize({ width: 1280, height: 520 });
  await firstVisit(page, 'Start from zero');
  await page.goto('/learn/1');
  await press(page, 'See names');
  const [first, last] = [page.getByRole('menuitem').first(), page.getByRole('menuitem').last()];
  await expect(last).not.toBeInViewport();

  await first.hover();
  await page.mouse.wheel(0, 2000);
  await expect(last).toBeInViewport({ ratio: 1 });

  await page.keyboard.press('Home');
  await expect(first).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('End');
  await expect(last).toBeInViewport({ ratio: 1 });
});

test('every exercise fits an iPhone without scrolling', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only for phones');
  test.slow();
  // What Safari leaves of the screen under its bars.
  await page.setViewportSize(devices['iPhone 15'].viewport);
  const tooTall: string[] = [];
  const met = new Set<string>();
  for (const lesson of ['raides-1', 'raides-r', 'labas-1', 'valgykla-p2']) {
    await page.goto(`/lesson/${lesson}`);
    await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
    while (await inLesson(page)) {
      const hidden = await page.getByRole('main').evaluate((main) => main.scrollHeight - main.clientHeight);
      const title = await answer(page);
      met.add(title.replace(/“.+”/, '…'));
      if (hidden > 0) tooTall.push(`${title} (${lesson}): ${hidden}px`);
      await press(page, 'Continue');
    }
  }
  expect(tooTall).toEqual([]);
  expect(met.size).toBeGreaterThan(7);
});

/** Opens and closes the keyboard of a phone. A browser in a test has none, so this covers the page as an iPhone does. */
async function fakeKeyboard(page: Page) {
  await page.addInitScript(() => {
    const view = window.visualViewport as VisualViewport;
    const left = { height: 0, offsetTop: 0 };
    const { get: height } = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height') ?? {};
    Object.defineProperty(view, 'height', { get: () => left.height || height?.call(view) });
    Object.defineProperty(view, 'offsetTop', { get: () => left.offsetTop });
    Object.assign(window, {
      leave: (height: number, offsetTop: number) => {
        Object.assign(left, { height, offsetTop });
        view.dispatchEvent(new Event('resize'));
      },
    });
  });
  type Leave = { leave: (height: number, offsetTop: number) => void };
  const leave = (height: number, offsetTop: number) =>
    page.evaluate(([h, top]) => (window as unknown as Leave).leave(h, top), [height, offsetTop] as const);
  const lesson = page.locator('[data-keyboard]');
  return {
    async open(height: number, offsetTop: number) {
      await leave(height, offsetTop);
      await expect(lesson).toHaveCSS('height', `${height}px`);
      await expect(lesson).toHaveCSS('top', `${offsetTop}px`);
    },
    async close() {
      await leave(0, 0);
      await expect(lesson).toHaveCount(0);
    },
  };
}

/** Nothing of them is cut off, by the window or by what they scroll in. */
async function expectWhole(page: Page, size: string, ...others: Locator[]) {
  const letters = page.getByRole('group', { name: 'Lithuanian letters' }).getByRole('button');
  for (const part of [page.getByLabel('Your answer'), ...(await letters.all()), ...others])
    await expect(part, size).toBeInViewport({ ratio: 1, timeout: 1000 });
}

const questionOn = (page: Page) => page.getByRole('main').locator('button[aria-label=Listen], p[lang=en]');

/** Where the parts that someone types with are, from the top of the window. */
async function typingParts(page: Page) {
  const main = page.getByRole('main');
  const edges = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw new Error('Nothing to measure');
    return { top: box.y, bottom: box.y + box.height, left: box.x, right: box.x + box.width };
  };
  const letters = await main.getByRole('group', { name: 'Lithuanian letters' }).getByRole('button').all();
  return {
    question: await edges(questionOn(page)),
    field: await edges(page.getByLabel('Your answer')),
    letters: await Promise.all(letters.map(edges)),
    check: await edges(page.getByRole('button', { name: 'Check', exact: true })),
  };
}

/** Goes through a lesson with right answers, and stops at the first of both exercises with typing. */
async function atTyping(page: Page, look: (title: string) => Promise<void>) {
  const met = new Set<string>();
  await page.goto('/lesson/labas-r');
  await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
  while (met.size < 2 && (await inLesson(page))) {
    const title = await page.getByRole('main').getByRole('heading', { level: 1 }).innerText();
    if (title.startsWith('Type ') && !met.has(title)) {
      met.add(title);
      await page.getByLabel('Your answer').focus();
      await look(title);
    }
    await answer(page);
    await press(page, 'Continue');
  }
  expect([...met].sort()).toEqual(['Type it in Lithuanian', 'Type what you hear']);
}

/** Lets a test refuse to play, as a phone does before the first tap. The hint to tap the speaker comes then. */
async function refuseSound(page: Page) {
  await page.addInitScript(() => {
    const { get: state } = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state') ?? {};
    const { play } = HTMLMediaElement.prototype;
    const refuses = () => document.documentElement.dataset.silent;
    Object.defineProperty(BaseAudioContext.prototype, 'state', {
      get() {
        return refuses() ? 'suspended' : state?.call(this);
      },
    });
    HTMLMediaElement.prototype.play = function () {
      return refuses() ? Promise.reject(new Error('Refused')) : play.call(this);
    };
    speechSynthesis.getVoices = () => [];
  });
  return (refuses: boolean) =>
    page.evaluate((silent) => {
      if (silent) document.documentElement.dataset.silent = 'yes';
      else delete document.documentElement.dataset.silent;
    }, refuses);
}

test('typing leaves the question, the letters and Check above the keyboard', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only for phones');
  const keyboard = await fakeKeyboard(page);
  const silence = await refuseSound(page);
  await atTyping(page, async (title) => {
    if (title === 'Type what you hear') {
      await silence(true);
      await page.getByRole('button', { name: 'Listen', exact: true }).click();
      await expect(page.getByText('Tap the speaker to listen')).toBeVisible();
      await silence(false);
    }
    // The window, and what the keyboard leaves of it: an app on the home screen, Safari, and the smallest phones.
    // The phone pushes the page up to show the field, or leaves it where it is.
    for (const [width, height, left] of [
      [402, 812, 442],
      [390, 664, 370],
      [375, 547, 290],
      [320, 568, 300],
    ] as const)
      for (const top of [height - left, 0]) {
        const size = `${title}, ${width} by ${left}, from ${top}`;
        await page.setViewportSize({ width, height });
        await keyboard.open(left, top);
        await expectWhole(page, size, questionOn(page));
        const { question, field, letters, check } = await typingParts(page);
        for (const part of [question, field, ...letters, check]) {
          expect(part.top, size).toBeGreaterThanOrEqual(top);
          expect(part.bottom, size).toBeLessThanOrEqual(top + left);
          expect(part.left, size).toBeGreaterThanOrEqual(0);
          expect(part.right, size).toBeLessThanOrEqual(width);
        }
        expect(letters.length).toBe(9);
        expect(new Set(letters.map((letter) => letter.top)).size, size).toBe(1);
        await keyboard.close();
        await expect(page.getByText('Your answer'), size).toBeInViewport({ ratio: 1 });
      }
  });
});

test('the field and the letters stay in view when a keyboard grows, and on a phone on its side', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Only for phones');
  const keyboard = await fakeKeyboard(page);
  await atTyping(page, async (title) => {
    // First with room for everything, and then with a bar of suggestions.
    for (const [width, height, before, after, letters] of [
      [375, 547, 380, 250, '16px'],
      [375, 547, 380, 250, '20px'],
      [844, 390, 200, 120, '16px'],
    ] as const) {
      const size = `${title}, ${width} by ${after}, letters of ${letters}`;
      await page.setViewportSize({ width, height });
      await page.evaluate(
        (size) => Object.assign(document.documentElement.style, { fontSize: size }),
        letters,
      );
      await keyboard.open(before, 0);
      await keyboard.open(after, 0);
      await expectWhole(page, size);
      // The rest is a swipe away.
      const check = page.getByRole('button', { name: 'Check', exact: true });
      await check.scrollIntoViewIfNeeded();
      expect((await typingParts(page)).check.bottom, size).toBeLessThanOrEqual(after);
      await keyboard.close();
    }
    await page.evaluate(() => document.documentElement.removeAttribute('style'));
    await page.setViewportSize({ width: 412, height: 839 });
  });
});

test('on a small phone, a card leaves its step in view', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Only for phones');
  await page.setViewportSize({ width: 320, height: 568 });
  await firstVisit(page, 'Start from zero');
  await page.goto('/learn/1');
  await press(page, /^Start: /);
  await expect(page.getByRole('dialog')).toBeVisible();
  const box = async (part: Locator) => (await part.boundingBox()) ?? { y: Number.NaN, height: Number.NaN };
  const step = await box(page.getByRole('button', { name: /^Start: / }));
  const bar = await box(page.locator('header').filter({ hasText: 'Level 1' }));
  const card = await box(page.getByRole('dialog'));
  expect(step.y).toBeGreaterThan(bar.y + bar.height);
  expect(card.y + card.height).toBeLessThanOrEqual(568);
});

test('the path makes room for the card of a step at the bottom, and for the topic someone comes back to', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Only for phones');
  await firstVisit(page, 'Start from zero');
  await page.goto('/learn/1');
  const step = page.getByRole('button', { name: /, locked$/ }).nth(8);
  await step.evaluate((button) => button.scrollIntoView({ block: 'end' }));
  const before = await step.boundingBox();
  await step.click();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  const edges = (part: Locator) =>
    part.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    });
  await expect.poll(async () => (await edges(step)).top).toBeLessThan((before?.y ?? 0) - 100);
  await expect
    .poll(async () => (await edges(card)).top - (await edges(step)).bottom)
    .toBeGreaterThanOrEqual(0);
  expect((await edges(step)).top).toBeGreaterThan((await edges(page.locator('header'))).bottom);

  // The name of the topic stands right under the bar.
  await page.goto('/learn/1#maistas');
  const gap = async () =>
    (await edges(page.locator('#maistas'))).top - (await edges(page.locator('header'))).bottom;
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
  expect(await gap()).toBeLessThan(40);
});

test('the mark on a letter never covers it', async ({ page }) => {
  /** How far the closest mark is from the ink of its letter, or below 0 when they touch. */
  const room = () =>
    page
      .getByRole('main')
      .locator('button[aria-pressed]:has(svg)')
      .evaluateAll((tiles) =>
        Math.min(
          ...tiles.map((tile) => {
            const letter = tile.querySelector('[lang=lt]') as Element;
            const text = document.createRange();
            text.selectNodeContents(letter);
            const line = text.getBoundingClientRect();
            const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
            const { fontWeight, fontSize, fontFamily } = getComputedStyle(letter);
            pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
            const ink = pen.measureText(letter.textContent ?? '');
            const baseline = line.top + ink.fontBoundingBoxAscent;
            const mark = (tile.querySelector('svg') as Element).getBoundingClientRect();
            return Math.max(
              mark.left - line.right,
              mark.top - (baseline + ink.actualBoundingBoxDescent),
              baseline - ink.actualBoundingBoxAscent - mark.bottom,
            );
          }),
        ),
      );

  // The test has every letter. A short lesson can go without this exercise.
  await page.goto('/lesson/raides-r');
  const title = page.getByRole('main').getByRole('heading', { level: 1 });
  await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
  while ((await title.innerText()) !== 'Which letter do you hear?') {
    await answer(page);
    await press(page, 'Continue');
  }
  await answerWrongly(page);
  await expect(page.getByRole('main').locator('button[aria-pressed]:has(svg)')).toHaveCount(2);
  for (const [width, height] of [
    [320, 568],
    [390, 664],
    [430, 932],
    [640, 360],
    [768, 1024],
    [1280, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    expect(await room(), `${width} by ${height}`).toBeGreaterThanOrEqual(0);
  }
});

test('the ring of the speaker stays clear of the slow one and of the hint', async ({ page }) => {
  const silence = await refuseSound(page);
  // One has the speakers next to each other, and the other has them under each other on a phone.
  for (const [lesson, title] of [
    ['raides-r', 'Which letter do you hear?'],
    ['labas-r', 'Type what you hear'],
  ]) {
    await page.goto(`/lesson/${lesson}`);
    const heading = page.getByRole('main').getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    while ((await heading.innerText()) !== title) {
      await answer(page);
      await press(page, 'Continue');
    }
    await silence(true);
    const speaker = page.getByRole('button', { name: 'Listen', exact: true });
    await speaker.click();
    await expect(page.getByText('Tap the speaker to listen')).toBeVisible();
    const room = await speaker.evaluate(async (button: HTMLElement) => {
      const hint = [...document.querySelectorAll('p')].find(({ textContent }) =>
        textContent?.startsWith('Tap the'),
      );
      const words = document.createRange();
      words.selectNodeContents(hint as Element);
      const slow = document.querySelector('[aria-label="Listen slowly"]') as Element;
      // How far the ring can go to the right or down. Measured first, because the hint goes away for a moment at a tap.
      const rest = button.getBoundingClientRect();
      const [toSlow, toHint] = [slow, words].map((other) => {
        const { left, top } = other.getBoundingClientRect();
        return Math.max(left - rest.right, top - rest.bottom);
      }) as [number, number];
      let reach = 0;
      button.click();
      // The ring grows for half a second, twice.
      const end = performance.now() + 900;
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame);
        const ring = button.querySelector('span')?.getBoundingClientRect();
        const at = button.getBoundingClientRect();
        if (ring) reach = Math.max(reach, ring.right - at.right, ring.bottom - at.bottom);
      }
      return { reach, toSlow, toHint };
    });
    expect(room.reach, title).toBeGreaterThan(5);
    expect(room.toSlow, title).toBeGreaterThan(room.reach);
    expect(room.toHint, title).toBeGreaterThan(room.reach);
  }
});

test('on an iPhone, a lesson works with the switches that make buttons tick', async ({
  browser,
  isMobile,
}) => {
  test.skip(!isMobile, 'Only for phones');
  const { defaultBrowserType, ...iPhone } = devices['iPhone 15'];
  const page = await (await browser.newContext(iPhone)).newPage();
  await listen(page);
  await page.addInitScript(() => {
    Object.defineProperty(HTMLInputElement.prototype, 'switch', { value: true });
    Object.assign(window, { ticks: 0 });
    document.addEventListener(
      'change',
      (event) => {
        if (event.isTrusted) (window as unknown as { ticks: number }).ticks++;
      },
      true,
    );
  });
  await page.goto('/lesson/raides-1');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { ticks: number }).ticks)).toBeGreaterThan(8);

  await page.goto('/lesson/labas-1');
  expect(await answer(page)).toBe('What does it mean?'); // With word tiles, which move when tapped.
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  await expect(page.getByText('Not quite')).toHaveCount(0);
});
