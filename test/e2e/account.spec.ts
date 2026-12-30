import { expect, type Page, test } from '@playwright/test';
import { lastCodeFor } from './api-log';

/* Signing in for real: with the API, the code from its log, and Chromium's own device for passkeys. */

const press = (page: Page, name: string) => page.getByRole('button', { name }).click();
const passkeys = (page: Page) => page.getByRole('button', { name: /^Remove the passkey/ });

/** A phone that finds the right face every time. */
async function addDevice(page: Page) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('WebAuthn.enable');
  const { authenticatorId } = await browser.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return {
    /** Whether it's the right face. */
    recognises: (isUserVerified: boolean) =>
      browser.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
  };
}

async function signInWithCode(page: Page, address: string) {
  await page.goto('/sign-in?from=settings');
  await page.getByLabel('Your email address').fill(address);
  await press(page, 'Email me a code');
  const digits = page.getByLabel('The six digits');
  await expect(digits).toBeVisible();
  await expect.poll(() => lastCodeFor(address)).toBeTruthy();
  await digits.fill(lastCodeFor(address) ?? '');
  await press(page, 'Make a new account');
  await expect(page.getByRole('heading', { name: 'Sign in faster next time' })).toBeVisible();
}

test('someone adds a passkey, signs in with it, and removes it', async ({ page }) => {
  const address = `ona-${crypto.randomUUID()}@example.org`;
  const device = await addDevice(page);
  await signInWithCode(page, address);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('heading', { name: 'Your passkey is ready' })).toBeVisible();
  await press(page, 'Continue');

  await expect(passkeys(page)).toHaveCount(1);
  await press(page, 'Add a passkey');
  await expect(page.getByRole('alert')).toHaveText('This device already has a passkey for your account.');

  await press(page, 'Sign out');
  await expect(page).not.toHaveURL(/settings/);
  await page.goto('/sign-in?from=settings');
  await device.recognises(false);
  await press(page, 'Use a passkey');
  await expect(page.getByRole('alert')).toContainText('sign in another way');
  await device.recognises(true);
  await press(page, 'Use a passkey');
  await expect(page.getByText(address)).toBeVisible();

  await passkeys(page).click();
  await press(page, 'Remove it');
  await expect(passkeys(page)).toHaveCount(0);
  await expect(page.getByRole('main')).toBeFocused();
  await expect(page.getByText(address)).toBeVisible();

  // The device still has it, but it doesn't open anything any more.
  await press(page, 'Sign out');
  await expect(page).not.toHaveURL(/settings/);
  await page.goto('/sign-in');
  await press(page, 'Use a passkey');
  await expect(page.getByRole('alert')).toHaveText(/doesn’t work any more/);
});

test('someone who wants no passkey isn’t asked again, and can add one in the settings', async ({ page }) => {
  await addDevice(page);
  await signInWithCode(page, `jonas-${crypto.randomUUID()}@example.org`);
  await press(page, 'Not now');
  await expect(page).toHaveURL(/\/settings$/);

  await page.goto('/signed-in?from=settings');
  await expect(page).toHaveURL(/\/settings$/);
  await press(page, 'Add a passkey');
  await expect(passkeys(page)).toHaveCount(1);
});
