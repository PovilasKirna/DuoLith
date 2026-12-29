import { expect, test, type Page } from '@playwright/test';
import { items, plain } from './course';

/** Answers the exercise on screen correctly, reading it the way a learner would. */
async function answer(page: Page) {
  const stage = page.locator('#stage');
  const title = await stage.getByRole('heading').first().innerText();
  const option = (text: string) => stage.getByRole('button', { name: text, exact: true });

  const picture = title.match(/^Which one is “(.+)”\?$/);
  if (picture) {
    await option(items.find((i) => i.k === 'w' && i.en === picture[1])!.lt).click();
  } else if (title === 'What does it mean?') {
    const lt = (await stage.locator('[lang=lt]').first().innerText()).trim();
    await option(items.find((i) => plain(i.lt) === lt)!.en).click();
  } else if (title.startsWith('Choose the')) {
    const shown = (await stage.locator('p.big').innerText()).replace(/\u00a0/g, '_');
    const drill = items.find((i) => i.k === 'd' && i.lt.replace(/\[.+?\]/, '_') === shown)!;
    await option(drill.lt.match(/\[(.+?)\]/)![1]!).click();
  } else if (title === 'Match the pairs') {
    for (const lt of await stage.locator('.opt[lang=lt]').allInnerTexts()) {
      const all = items.filter((i) => plain(i.lt) === lt).map((i) => i.en);
      const en = (await stage.locator('.opt[lang=en]').allInnerTexts()).find((t) => all.includes(t))!;
      await option(lt).click();
      await option(en).click();
    }
    return; // it checks itself
  } else throw new Error(`No answer known for “${title}”`);
  await page.getByRole('button', { name: 'Check' }).click();
}

test('a new learner finishes the first lesson and keeps their progress', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => r.url().startsWith('http://localhost') && r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  page.on('console', (m) => m.type() === 'error' && /content security policy/i.test(m.text()) && problems.push(m.text()));
  const clip = page.waitForResponse((r) => /\/voice\/.+\.mp3$/.test(r.url()));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Level 1' })).toBeVisible();
  await page.locator('.node button').first().click();
  await page.getByRole('button', { name: /^Start/ }).click();

  const next = page.getByRole('button', { name: 'Continue' });
  for (let n = 0; n < 40 && !(await page.locator('#stage .res').isVisible()); n++) {
    await answer(page);
    await expect(next).toBeVisible();
    await expect(page.locator('#foot')).toHaveClass(/good/);
    await next.click();
  }
  await expect(page.locator('#stage .res')).toBeVisible();
  expect((await clip).ok()).toBe(true);

  while (await next.isVisible()) await next.click();
  const done = page.locator('.node.done');
  await expect(done).toHaveCount(1);
  await page.reload();
  await expect(done).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('level links work, including the old ones', async ({ page }) => {
  for (const link of ['/#level-3', '/#klase-3']) {
    await page.goto('about:blank');
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Level 3' })).toBeVisible();
  }
});

test('learners see no editing tools', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Practise' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Studio' })).toHaveCount(0);
});
