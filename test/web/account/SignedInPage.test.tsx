import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { Account, AccountService } from '@/app/services';
import { PROGRESS_KEY } from '@/engine/progress-store';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const NEW: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  hasJustSignedIn: true,
  isOfferDue: true,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'passkey'],
};
const OFFER = 'Sign in faster next time';

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function open(account: Account | null, options: Partial<AccountService> = {}, path = '/signed-in') {
  const { service, ask } = fakeAccount(account, options);
  const page = await renderAt(path, { done: ['raides-1'], progress: { learner: ONA }, account: service });
  return { service, ask, ...page };
}

test.each([
  ['/signed-in?from=settings', '/settings'],
  ['/signed-in', '/learn/1'],
  // Nobody is sent to another site from here.
  ['/signed-in?from=https://example.com', '/learn/1'],
])('“Not now” goes on from %s, and is the last time', async (from, to) => {
  const { service, path } = await open(NEW, {}, from);
  expect(await screen.findByRole('heading', { name: OFFER })).toBeInTheDocument();
  await press('Not now');
  expect(service.answerOffer).toHaveBeenCalledExactlyOnceWith(ONA);
  await waitFor(() => expect(path()).toBe(to));
});

test('“Not now” goes on without a connection too', async () => {
  const answerOffer = vi.fn().mockRejectedValue(new Error());
  const { path } = await open(NEW, { answerOffer }, '/signed-in?from=settings');
  await screen.findByRole('heading', { name: OFFER });
  await press('Not now');
  await waitFor(() => expect(path()).toBe('/settings'));
});

test('a new passkey is confirmed before it goes on', async () => {
  const { service, path } = await open(NEW, {}, '/signed-in?from=settings');
  await screen.findByRole('heading', { name: OFFER });
  await press('Add a passkey');
  expect(service.addPasskey).toHaveBeenCalledExactlyOnceWith(ONA);
  expect(await screen.findByRole('heading', { name: 'Your passkey is ready' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus());
  // Only the button has the focus, so a screen reader says the rest with it.
  expect(screen.getByRole('button', { name: 'Continue' })).toHaveAccessibleDescription(
    'Your passkey is ready Choose “Use a passkey” the next time you sign in.',
  );
  await press('Continue');
  await waitFor(() => expect(path()).toBe('/settings'));
});

test.each([
  ['cancelled', 'No passkey was added.'],
  ['too-long-ago', 'You can add one in the settings.'],
] as const)('someone whose passkey wasn’t added can still go on: %s', async (result, words) => {
  await open(NEW, { addPasskey: async () => result });
  await screen.findByRole('heading', { name: OFFER });
  await press('Add a passkey');
  expect(await screen.findByRole('alert')).toHaveTextContent(words);
  expect(screen.getByRole('button', { name: 'Not now' })).toBeEnabled();
});

test.each<[string, Account | null, Partial<AccountService>]>([
  ['who has answered', { ...NEW, isOfferDue: false }, {}],
  ['who signed in long ago', { ...NEW, hasJustSignedIn: false }, {}],
])('nothing is offered to someone %s', async (_, account, options) => {
  const { path } = await open(account, options, '/signed-in?from=settings');
  await waitFor(() => expect(path()).toBe('/settings'));
  expect(screen.queryByRole('heading', { name: OFFER })).not.toBeInTheDocument();
});

test('what was read while the app loaded is enough, also before the progress is here', async () => {
  const { service } = fakeAccount(NEW);
  await renderAt('/signed-in', { progress: { learner: 'a-guest' }, account: service, atStart: NEW });
  expect(await screen.findByRole('heading', { name: OFFER })).toBeInTheDocument();
  expect(service.read).not.toHaveBeenCalled();
});

test('the progress can arrive at any time, and the page stays where it is', async () => {
  const { service, path, progress } = await open(NEW);
  await screen.findByRole('heading', { name: OFFER });
  vi.mocked(service.read).mockResolvedValue({ ...NEW, isOfferDue: false });
  await press('Add a passkey');
  await screen.findByRole('heading', { name: 'Your passkey is ready' });
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress().progress, learner: 'someone-else' }));
  await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY })));
  expect(progress().progress.learner).toBe('someone-else');
  expect(path()).toBe('/signed-in');
  expect(screen.getByRole('heading', { name: 'Your passkey is ready' })).toBeInTheDocument();
});

test('while the progress is on its way, the page starts at its title', async () => {
  await open(NEW, { read: () => new Promise(() => {}) });
  await waitFor(() => expect(screen.getByRole('heading', { name: 'You’re signed in' })).toHaveFocus());
});

test('without a connection, it doesn’t go on as if there were no second step', async () => {
  const { service, path } = await open(null, {}, '/signed-in?from=settings');
  expect(await screen.findByRole('heading', { name: 'No connection' })).toBeInTheDocument();
  expect(path()).toBe('/signed-in');
  vi.mocked(service.read).mockResolvedValue({
    ...NEW,
    learner: null,
    waysToSignIn: [],
    needsSecondStep: true,
  });
  await press('Try again');
  expect(await screen.findByRole('heading', { name: 'One more step' })).toBeInTheDocument();
});

test('someone who can’t wait for the connection can go on', async () => {
  const { path } = await open(null, {}, '/signed-in?from=settings');
  await screen.findByRole('heading', { name: 'No connection' });
  await press('Go on without it');
  await waitFor(() => expect(path()).toBe('/settings'));
});

test('an authenticator app can be added instead, and that’s an answer too', async () => {
  const { service, path } = await open(NEW);
  await screen.findByRole('heading', { name: OFFER });
  await press('Add an authenticator');
  expect(service.answerOffer).toHaveBeenCalledExactlyOnceWith(ONA);
  await waitFor(() => expect(path()).toBe('/settings/two-step'));
});

test('a browser without passkeys only gets the app', async () => {
  await open(NEW, { canUsePasskeys: () => false });
  expect(await screen.findByRole('heading', { name: 'Keep your account safe' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add an authenticator' })).toHaveFocus());
  expect(screen.queryByRole('button', { name: 'Add a passkey' })).not.toBeInTheDocument();
});

test('someone who has the app already only gets the passkey', async () => {
  await open({ ...NEW, hasTwoSteps: true });
  await screen.findByRole('heading', { name: OFFER });
  expect(screen.queryByRole('button', { name: 'Add an authenticator' })).not.toBeInTheDocument();
});

test('there’s no offer when there’s nothing left to add', async () => {
  const { path } = await open({ ...NEW, hasTwoSteps: true }, { canUsePasskeys: () => false });
  await waitFor(() => expect(path()).toBe('/learn/1'));
});

test('the question about the guest’s progress comes before the offer', async () => {
  const { ask } = await open(NEW);
  await screen.findByRole('heading', { name: OFFER });
  act(() => ask(true));
  expect(await screen.findByRole('dialog', { name: 'Add the progress from this browser?' })).toBeVisible();
  await press('Add it');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'Add a passkey' })).toBeEnabled();
});
