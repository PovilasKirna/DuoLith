import { execFileSync } from 'node:child_process';
import { expect, type Page, test } from '@playwright/test';
import { addDevice, press, signInWithCode } from './account';
import { listen } from './learner';

/* The admin panel with the API, the real course, and someone who got a role by the command that makes the first admin. */

test.beforeEach(({ page }) => listen(page));

function makeAdmin(learner: string) {
  const api = ['run', '--project', 'api/src/Gandrius.Api', '-c', 'Release', '--no-build', '--'];
  execFileSync('dotnet', [...api, 'make-admin', learner, 'Ona']);
}

const line = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 });

test('an admin listens, checks, takes back, and goes on later', async ({ page }) => {
  await addDevice(page);
  await signInWithCode(page, `ona-${crypto.randomUUID()}@example.org`);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('heading', { name: 'Your passkey is ready' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();

  const { learner } = await (await page.request.get('/api/account')).json();
  makeAdmin(learner);
  await page.goto('/sign-in?from=admin');
  await press(page, 'Use a passkey');

  await expect(page).toHaveURL(/\/admin$/);
  await page
    .getByRole('main')
    .getByRole('link', { name: /^Go on/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/admin\/check$/);
  await expect(line(page)).toBeFocused();
  // Everyone's checks are in the same database, so a run before this one can have left some.
  await page.goto('/admin/check?topic=gimtadienis&show=all');
  const first = await line(page).innerText();
  await page.keyboard.press(' ');
  await page.waitForFunction(() => document.documentElement.dataset.heard);
  await page.keyboard.press('Enter');
  await expect(line(page)).not.toHaveText(first);

  const second = await line(page).innerText();
  await page.keyboard.press('s');
  await expect(page.getByText(`${second} Sound is wrong`)).toBeVisible();
  await press(page, 'Add a note');
  await page.getByLabel('Note').fill('too fast');
  await press(page, 'Save the note');
  await expect(page.getByText(`${second} Sound is wrong: too fast`)).toBeVisible();

  const third = await line(page).innerText();
  await page.keyboard.press('t');
  await expect(line(page)).not.toHaveText(third);
  const saved = page.waitForResponse('**/api/admin/checks');
  await press(page, 'Undo');
  expect((await saved).status()).toBe(204);
  await expect(line(page)).toHaveText(third);

  await page.goto('/admin/check/list?topic=gimtadienis&show=sound');
  await expect(page.getByRole('row').filter({ hasText: second })).toContainText('Sound is wrong: too fast');
  await expect(page.getByRole('row').filter({ hasText: third })).toHaveCount(0);

  await page.goto('/admin/check?topic=gimtadienis');
  await expect(line(page)).toHaveText(third);
});
