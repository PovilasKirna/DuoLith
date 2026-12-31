import { expect, type Page } from '@playwright/test';
import { lastCodeFor } from './api-log';

export const press = (page: Page, name: string) => page.getByRole('button', { name }).click();

/** A phone that finds the right face every time. */
export async function addDevice(page: Page) {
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
    /** Whether someone touches the device when it asks. */
    answers: (enabled: boolean) =>
      browser.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled }),
    /** Whether it's the right face. */
    recognises: (isUserVerified: boolean) =>
      browser.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified }),
  };
}

export async function signInWithCode(page: Page, address: string) {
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
