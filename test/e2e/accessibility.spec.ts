import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { answer, answerWrongly, inLesson, listen, playLesson } from './learner';

/*
 * Runs axe on every page and exercise, in light and dark. It finds missing names, weak contrast and wrong roles. It
 * can't tell whether the order of things makes sense, or whether a name says the right thing.
 */

// Colours are measured, so nothing may be halfway through fading in.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  await listen(page);
});
test.afterEach(() => expect([...new Set(problems)]).toEqual([]));

const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name }).click();

async function inspect(page: Page, what: string, part = 'html') {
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
}

test('the first visit and the placement test', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Start from zero' })).toBeVisible();
  await inspect(page, 'welcome');
  await press(page, 'I know some already');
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

test('the pages around lessons', async ({ page }) => {
  await page.goto('/lesson/raides-1');
  await playLesson(page);
  await expect(page.getByRole('heading', { name: 'Puiku!' })).toBeVisible();
  await inspect(page, 'results');
  await press(page, 'Continue');
  await inspect(page, 'streak');

  for (const [path, heading] of [
    ['/topic/raides', 'Raidės'],
    ['/topic/kambarys', 'Kambarys'],
    ['/practise', 'Practise'],
    ['/words', 'My words'],
    ['/nowhere', 'Page not found'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeAttached();
    await inspect(page, path);
  }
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

for (const lesson of ['raides-1', 'labas-1', 'valgykla-2'])
  test(`the exercises of ${lesson}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'They look the same on wide screens');
    const met = new Set<string>();
    await page.goto(`/lesson/${lesson}`);
    await expect(page.getByRole('button', { name: 'Quit lesson' })).toBeVisible();
    while (await inLesson(page)) {
      const title = await page.getByRole('main').getByRole('heading', { level: 1 }).innerText();
      const kind = title.replace(/“.+”/, '…');
      const isNew = !met.has(kind);
      met.add(kind);
      if (isNew) await inspect(page, kind);
      await answer(page);
      if (isNew) await inspect(page, `${kind}, answered`);
      await press(page, 'Continue');
    }
    expect(met.size).toBeGreaterThan(2);
  });

test('a wrong answer, leaving a lesson, and running out of hearts', async ({ page }) => {
  await page.goto('/lesson/raides-1');
  const outOfHearts = page.getByRole('heading', { name: 'Out of hearts' });
  for (let n = 0; n < 12 && !(await outOfHearts.isVisible()); n++) {
    await answerWrongly(page);
    if (n === 0) {
      await inspect(page, 'wrong answer');
      await press(page, 'Quit lesson');
      await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toBeVisible();
      await inspect(page, 'quit?');
      await page.keyboard.press('Escape');
    }
    await press(page, 'Continue');
    if (!(await outOfHearts.isVisible()) && (await page.getByText('Let’s go over').isVisible())) {
      await inspect(page, 'going over mistakes');
      await press(page, 'Continue');
    }
  }
  await expect(outOfHearts).toBeVisible();
  await inspect(page, 'out of hearts');
});
