import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { type Account, type AccountService, type AddPasskeyAnswer, UnsavedAnswers } from '@/app/services';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const GUEST: Account = {
  learner: null,
  waysToSignIn: [],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'email', 'passkey'],
};
const ACCOUNT: Account = {
  ...GUEST,
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
};
const PHONE = { id: 'AQ', name: 'Safari on an iPhone', createdAt: '2026-12-30T10:00:00Z' };

const button = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => userEvent.click(await button(name));

async function open(path: string, account: Account, options: Partial<AccountService> = {}) {
  const { service } = fakeAccount(account, options);
  await renderAt(path, { done: ['raides-1'], progress: { learner: account.learner }, account: service });
  return service;
}

describe('signing in with a passkey', () => {
  test.each([
    ['/sign-in', '/'],
    ['/sign-in?from=settings', '/settings'],
    ['/settings', '/settings'],
  ])('from %s opens %s', async (path, next) => {
    const service = await open(path, GUEST);
    await press('Use a passkey');
    expect(service.open).toHaveBeenCalledExactlyOnceWith(next);
    // Until the page has loaded again.
    expect(await button('Use a passkey')).toBeDisabled();
    expect(await button('Continue with Google')).toBeDisabled();
  });

  test.each([
    ['cancelled', 'If you have no passkey here yet, sign in another way.'],
    ['refused', 'This passkey doesn’t work any more.'],
    ['ended', 'That took too long.'],
  ] as const)('says why it didn’t work: %s', async (result, words) => {
    const service = await open('/sign-in', GUEST, { signInWithPasskey: async () => result });
    await press('Use a passkey');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
    expect(await button('Use a passkey')).toBeEnabled();
    expect(service.open).not.toHaveBeenCalled();
    // Only the last way that they tried says what went wrong.
    await press('Continue with Google');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test.each([
    [new Error(), /connection/],
    [new UnsavedAnswers(), /answers/],
  ])('nothing is lost when it can’t start', async (error, words) => {
    await open('/sign-in', GUEST, { signInWithPasskey: vi.fn().mockRejectedValue(error) });
    await press('Use a passkey');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
  });

  test('going back to the page makes the buttons work again', async () => {
    await open('/sign-in', GUEST);
    await press('Use a passkey');
    act(() => void dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));
    expect(await button('Use a passkey')).toBeEnabled();
    expect(await button('Continue with Google')).toBeEnabled();
  });

  test('is in the settings, also when it’s the only way that works', async () => {
    const service = await open('/settings', { ...GUEST, offered: ['passkey'] });
    await press('Use a passkey');
    expect(service.open).toHaveBeenCalledExactlyOnceWith('/settings');
  });

  test('isn’t there when the browser or the server can’t do it', async () => {
    await open('/sign-in', GUEST, { canUsePasskeys: () => false });
    await button('Continue with Google');
    expect(screen.queryByRole('button', { name: 'Use a passkey' })).not.toBeInTheDocument();
  });
});

describe('passkeys in the settings', () => {
  test('a new one is listed', async () => {
    const passkeys = vi.fn<AccountService['passkeys']>(async () => []);
    const service = await open('/settings/sign-in', ACCOUNT, { passkeys });
    await button('Add a passkey');
    passkeys.mockResolvedValue([PHONE]);
    await press('Add a passkey');
    expect(service.addPasskey).toHaveBeenCalledExactlyOnceWith(ONA);
    expect(await screen.findByText('Passkey, 30 Dec 2026')).toBeInTheDocument();
  });

  test.each<[AddPasskeyAnswer, string]>([
    ['cancelled', 'No passkey was added.'],
    ['already-there', 'This device already has a passkey for your account.'],
    ['refused', 'That didn’t work.'],
    ['ended', 'That took too long.'],
    ['too-many', 'You have 20 passkeys'],
  ])('says why none was added: %s', async (result, words) => {
    await open('/settings/sign-in', ACCOUNT, { addPasskey: async () => result });
    await press('Add a passkey');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
  });

  test('adding one long after the sign-in asks who it is, also with a passkey', async () => {
    const service = await open('/settings/sign-in', ACCOUNT, {
      addPasskey: async () => 'too-long-ago',
      passkeys: async () => [PHONE],
    });
    await press('Add a passkey');
    const dialog = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(dialog.getByText(/ten minutes to add a passkey/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Use a passkey' }));
    expect(service.open).toHaveBeenCalledExactlyOnceWith('/settings/sign-in');
  });

  test('Google isn’t enough for someone with a role, unless there’s a second step', async () => {
    const addPasskey = async () => 'too-long-ago' as const;
    const service = await open(
      '/settings/sign-in',
      { ...ACCOUNT, hasRole: true },
      {
        addPasskey,
        passkeys: async () => [PHONE],
      },
    );
    await press('Add a passkey');
    const dialog = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(dialog.getByRole('button', { name: 'Use a passkey' })).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();

    vi.mocked(service.read).mockResolvedValue({ ...ACCOUNT, hasRole: true, hasTwoSteps: true });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(await dialog.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
  });

  test('the only key of someone with a role stays, and they’re told why', async () => {
    await open(
      '/settings/sign-in',
      { ...ACCOUNT, hasRole: true },
      {
        passkeys: async () => [PHONE],
        removePasskey: async () => 'last-key',
      },
    );
    await press('Remove the passkey: Safari on an iPhone');
    await press('Remove it');
    const dialog = await screen.findByRole('dialog', { name: 'This is your only key' });
    expect(dialog).toHaveTextContent('Then you can remove this one.');
    await press('OK');
    expect(await button('Remove the passkey: Safari on an iPhone')).toBeInTheDocument();
  });

  test('one is removed only after a question', async () => {
    const passkeys = vi.fn<AccountService['passkeys']>(async () => [PHONE]);
    const service = await open('/settings/sign-in', ACCOUNT, { passkeys });
    await press('Remove the passkey: Safari on an iPhone');
    await press('Keep it');
    expect(service.removePasskey).not.toHaveBeenCalled();

    await press('Remove the passkey: Safari on an iPhone');
    passkeys.mockResolvedValue([]);
    await press('Remove it');
    expect(service.removePasskey).toHaveBeenCalledExactlyOnceWith(ONA, 'AQ');
    await waitFor(() => expect(screen.queryByText(/Safari on an iPhone/)).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });

  test('without a connection, one isn’t removed', async () => {
    await open('/settings/sign-in', ACCOUNT, {
      passkeys: async () => [PHONE],
      removePasskey: vi.fn().mockRejectedValue(new Error()),
    });
    await press('Remove the passkey: Safari on an iPhone');
    await press('Remove it');
    expect(await screen.findByRole('alert')).toHaveTextContent(/connection/);
    expect(await button('Remove it')).toBeEnabled();
  });

  test('an old browser can still remove them, but not add one', async () => {
    await open('/settings/sign-in', ACCOUNT, { passkeys: async () => [PHONE], canUsePasskeys: () => false });
    await button('Remove the passkey: Safari on an iPhone');
    expect(screen.queryByRole('button', { name: 'Add a passkey' })).not.toBeInTheDocument();
  });
});
