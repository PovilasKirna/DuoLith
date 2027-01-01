import { createHmac } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { addDevice, press, signInWithCode } from './account';
import { listen } from './learner';

/* Signing in for real: with the API, the code from its log, and Chromium's own device for passkeys. */

test.beforeEach(({ page }) => listen(page));

const passkeys = (page: Page) => page.getByRole('button', { name: /^Remove the passkey/ });

/** From the settings to the ways to sign in, and back. */
const openWays = (page: Page) => page.getByRole('link', { name: /^Signing in/ }).click();

async function signOut(page: Page) {
  await press(page, 'Back');
  await press(page, 'Sign out');
  await expect(page).not.toHaveURL(/settings/);
}

async function declineTheOffer(page: Page) {
  // It's saved in the background, and loading a page would stop that.
  const saved = page.waitForResponse('**/api/account/offer?*');
  await press(page, 'Not now');
  await expect(page).toHaveURL(/\/settings$/);
  expect((await saved).ok()).toBe(true);
}

test('someone adds a passkey, signs in with it, and removes it', async ({ page }) => {
  const address = `ona-${crypto.randomUUID()}@example.org`;
  const device = await addDevice(page);
  await signInWithCode(page, address);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('heading', { name: 'Your passkey is ready' })).toBeVisible();
  await press(page, 'Continue');

  await openWays(page);
  await expect(passkeys(page)).toHaveCount(1);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('alert')).toHaveText('This device already has a passkey for your account.');

  await signOut(page);
  await page.goto('/sign-in?from=settings');
  await device.recognises(false);
  await press(page, 'Use a passkey');
  await expect(page.getByRole('alert')).toContainText('sign in another way');
  await device.recognises(true);
  await press(page, 'Use a passkey');
  await openWays(page);
  await expect(page.getByText(address)).toBeVisible();

  await passkeys(page).click();
  await press(page, 'Remove it');
  await expect(passkeys(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Signing in' })).toBeFocused();
  await expect(page.getByText(address)).toBeVisible();

  // The device still has it, but it doesn't open anything any more.
  await signOut(page);
  await page.goto('/sign-in');
  await press(page, 'Use a passkey');
  await expect(page.getByRole('alert')).toHaveText(/doesn’t work any more/);
});

test('someone who wants no passkey isn’t asked again, and can add one in the settings', async ({ page }) => {
  await addDevice(page);
  await signInWithCode(page, `jonas-${crypto.randomUUID()}@example.org`);
  await declineTheOffer(page);

  await page.goto('/signed-in?from=settings');
  await expect(page).toHaveURL(/\/settings$/);
  await openWays(page);
  await press(page, 'Add a passkey');
  await expect(passkeys(page)).toHaveCount(1);
});

test('a passkey from a password manager that leaves something out works too', async ({ page }) => {
  await addDevice(page);
  // LastPass puts itself in the browser's place, and doesn't send these.
  await page.addInitScript(() => {
    const { toJSON } = PublicKeyCredential.prototype;
    PublicKeyCredential.prototype.toJSON = function () {
      const answer = toJSON.call(this);
      Object.assign(answer.response, { transports: undefined });
      return Object.assign(answer, { clientExtensionResults: undefined });
    };
  });
  await signInWithCode(page, `rasa-${crypto.randomUUID()}@example.org`);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('heading', { name: 'Your passkey is ready' })).toBeVisible();
  await press(page, 'Continue');
  await openWays(page);
  await expect(passkeys(page)).toHaveCount(1);
  await signOut(page);
  await page.goto('/sign-in?from=settings');
  await press(page, 'Use a passkey');
  await expect(page).toHaveURL(/\/settings$/);
});

test('a second tab that asks for a passkey takes over from the first one', async ({ page, context }) => {
  const device = await addDevice(page);
  const other = await context.newPage();
  await addDevice(other);
  await signInWithCode(page, `ona-${crypto.randomUUID()}@example.org`);
  await declineTheOffer(page);
  await openWays(page);
  await other.goto('/settings/sign-in');
  await device.answers(false);
  const asked = page.waitForResponse('**/api/account/passkeys/new?*');
  await press(page, 'Add a passkey');
  await asked;

  await press(other, 'Add a passkey');

  await expect(passkeys(other)).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveText('No passkey was added.');
  await device.answers(true);
  await press(page, 'Add a passkey');
  await expect(passkeys(page)).toHaveCount(2);
});

test('someone switches a reminder on, and it’s still on after a refresh', async ({ page }) => {
  await signInWithCode(page, `ona-${crypto.randomUUID()}@example.org`);
  await declineTheOffer(page);
  await page.getByRole('link', { name: /^Notifications/ }).click();
  const streak = page.getByRole('switch', { name: /^Streak reminder/ });
  await expect(streak).not.toBeChecked();
  const saved = page.waitForResponse('**/api/account/emails?*');
  await streak.click();
  expect((await saved).ok()).toBe(true);
  const told = page.waitForResponse('**/api/account/emails/time-zone?*');
  await page.reload();
  await expect(streak).toBeChecked();
  await expect(page.getByRole('switch', { name: /^Weekly summary/ })).not.toBeChecked();
  expect((await told).status()).toBe(204);
});

test('the button in an email is counted, and the address is clean', async ({ page }) => {
  const counted = page.waitForResponse('**/api/emails/opened/*/*');
  await page.goto('/privacy?email=StreakEnds&link=button');
  expect((await counted).status()).toBe(204);
  await expect(page.getByRole('heading', { name: 'What we save' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});

/** What an authenticator app shows now for this key, as RFC 6238 says. */
function showCode(key: string) {
  const bits = [...key].map((letter) =>
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0'),
  );
  const bytes = bits.join('').match(/.{8}/g) ?? [];
  const time = Buffer.alloc(8);
  time.writeBigInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac('sha1', Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2))))
    .update(time)
    .digest();
  const number = hash.readUInt32BE((hash.at(-1) ?? 0) & 15) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, '0');
}

test('someone adds an authenticator app, and switches it off', async ({ page }) => {
  await signInWithCode(page, `ona-${crypto.randomUUID()}@example.org`);
  await press(page, 'Add an authenticator');
  await press(page, 'Set it up');
  await expect(page.getByRole('img', { name: /^QR code/ })).toBeVisible();
  const link = await page.getByRole('link', { name: 'Open the app' }).getAttribute('href');
  const key = new URL(link ?? '').searchParams.get('secret') ?? '';
  const digits = page.getByLabel('The six digits');
  await digits.fill(showCode(key) === '012345' ? '012346' : '012345');
  await expect(page.getByRole('alert')).toContainText('That’s not the code.');

  await digits.fill(showCode(key));

  await expect(page.getByRole('heading', { name: 'Save your recovery codes' })).toBeFocused();
  await expect(page.getByRole('listitem')).toHaveCount(10);
  const saving = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Save as a file' }).click();
  expect((await saving).suggestedFilename()).toBe('gandrius-recovery-codes.txt');
  await press(page, 'I’ve saved them');
  await press(page, 'Switch off two-step sign-in');
  await press(page, 'Switch it off');
  await expect(page.getByRole('button', { name: 'Add an authenticator' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add an authenticator' })).toBeVisible();
});
