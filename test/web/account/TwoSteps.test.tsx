import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { type Account, type AccountService, type SecondStepAnswer, UnsavedAnswers } from '@/app/services';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const ACCOUNT: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  hasJustSignedIn: true,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'email', 'passkey'],
};
const PROTECTED = { ...ACCOUNT, hasTwoSteps: true };
const HALFWAY: Account = { ...ACCOUNT, learner: null, waysToSignIn: [], needsSecondStep: true };

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

async function open(path: string, account: Account, options: Partial<AccountService> = {}) {
  const { service } = fakeAccount(account, options);
  const progress = { learner: account.learner };
  return { service, ...(await renderAt(path, { done: ['raides-1'], progress, account: service })) };
}

describe('the second step of signing in', () => {
  const type = async (code: string) => userEvent.type(await screen.findByLabelText('The six digits'), code);

  test.each(['/signed-in', '/signed-in?from=settings'])(
    '%s asks for it and then loads again',
    async (page) => {
      const { service } = await open(page, HALFWAY);
      expect(await screen.findByRole('heading', { name: 'One more step' })).toBeInTheDocument();
      await waitFor(() => expect(screen.getByLabelText('The six digits')).toHaveFocus());
      await type('012345');
      expect(service.finishSignIn).toHaveBeenCalledExactlyOnceWith('012345');
      expect(service.open).toHaveBeenCalledExactlyOnceWith(page);
      expect(await screen.findByRole('heading', { name: 'You’re signed in' })).toBeInTheDocument();
    },
  );

  test.each<[SecondStepAnswer, string]>([
    ['wrong', 'Wait for the next one.'],
    ['locked', 'Try again in an hour, or sign in with a passkey.'],
    ['ended', 'Go back and sign in again.'],
  ])('says why it didn’t work: %s', async (result, words) => {
    const { service, path } = await open('/signed-in?from=settings', HALFWAY, {
      finishSignIn: async () => result,
    });
    await type('012345');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
    expect(service.open).not.toHaveBeenCalled();
    await press('Back');
    await waitFor(() => expect(path()).toBe('/sign-in'));
  });

  test.each([
    [new Error(), /connection/],
    [new UnsavedAnswers(), /answers/],
  ])('nothing is lost when it can’t be sent', async (error, words) => {
    await open('/signed-in', HALFWAY, { finishSignIn: vi.fn().mockRejectedValue(error) });
    await type('012345');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
  });

  test('a recovery code does it too', async () => {
    const finishSignIn = vi.fn<AccountService['finishSignIn']>(async () => 'wrong');
    const { service } = await open('/signed-in', HALFWAY, { finishSignIn });
    await type('012345');
    await press('Use a recovery code');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const field = screen.getByLabelText('Recovery code');
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.type(field, '2fbqc-9xkdp{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('not one of your codes');
    finishSignIn.mockResolvedValue('signed-in');
    await press('Sign in');
    expect(finishSignIn).toHaveBeenLastCalledWith('2fbqc-9xkdp');
    expect(service.open).toHaveBeenCalledExactlyOnceWith('/signed-in');
  });

  test('a passkey is enough by itself', async () => {
    const { service } = await open('/signed-in?from=settings', HALFWAY);
    await press('Use a passkey');
    expect(service.open).toHaveBeenCalledExactlyOnceWith('/settings');
    expect(service.finishSignIn).not.toHaveBeenCalled();
  });
});

describe('switching it on', () => {
  test('from the settings to the recovery codes', async () => {
    // It brings a clipboard, which this browser doesn't have.
    userEvent.setup();
    const { service, path } = await open('/settings/sign-in', ACCOUNT);
    await press('Add an authenticator');
    await waitFor(() => expect(path()).toBe('/settings/two-step'));
    expect(await screen.findByText(/nobody can let you back in/)).toBeInTheDocument();
    await press('Set it up');
    expect(service.startTwoSteps).toHaveBeenCalledExactlyOnceWith(ONA);
    expect(await screen.findByRole('img', { name: /^QR code/ })).toBeInTheDocument();
    expect(screen.getByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    await press('Copy the key');
    expect(await screen.findByText(/^Copied/)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('JBSWY3DPEHPK3PXP');
    expect(screen.getByRole('link', { name: 'Open the app' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^otpauth:/),
    );

    await userEvent.type(screen.getByLabelText('The six digits'), '012345');
    expect(service.switchOnTwoSteps).toHaveBeenCalledExactlyOnceWith(ONA, 'JBSWY3DPEHPK3PXP', '012345');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Save your recovery codes' })).toHaveFocus(),
    );
    expect(screen.getAllByRole('listitem').map((code) => code.textContent)).toEqual([
      '2FBQC-9XKDP',
      'R7H2M-4WJTN',
    ]);
    const file = screen.getByRole('link', { name: 'Save as a file' }).getAttribute('href') ?? '';
    expect(decodeURIComponent(file)).toContain('2FBQC-9XKDP\nR7H2M-4WJTN\n');
    await press('Copy them');
    expect(await navigator.clipboard.readText()).toBe('2FBQC-9XKDP\nR7H2M-4WJTN');
    expect(await screen.findByText(/^Copied/)).toBeInTheDocument();
    await press('I’ve saved them');
    await waitFor(() => expect(path()).toBe('/settings/sign-in'));
  });

  test('coming back from the app keeps the codes on the screen', async () => {
    const { service } = await open('/settings/two-step', ACCOUNT);
    await press('Set it up');
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    await screen.findByText('2FBQC-9XKDP');
    vi.mocked(service.read).mockResolvedValue(PROTECTED);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(screen.getByText('2FBQC-9XKDP')).toBeInTheDocument();
  });

  test('a browser that doesn’t allow copying says so', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    await open('/settings/two-step', ACCOUNT);
    await press('Set it up');
    await press('Copy the key');
    expect(await screen.findByText(/copy it by hand/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  test.each<[string, Account]>([
    ['signs out', { ...ACCOUNT, learner: null, waysToSignIn: [] }],
    ['signs in as someone else', { ...ACCOUNT, learner: '01a2c310-0000-7a0b-a501-315501960732' }],
  ])('the key is gone when another tab %s', async (_, account) => {
    const { service } = await open('/settings/two-step', ACCOUNT);
    await press('Set it up');
    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    vi.mocked(service.read).mockResolvedValue(account);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(screen.queryByText('JBSW Y3DP EHPK 3PXP')).not.toBeInTheDocument());
  });

  test('each step starts at its title', async () => {
    await open('/settings/two-step', ACCOUNT);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Two-step sign-in' })).toHaveFocus());
    await press('Set it up');
    await waitFor(() => expect(screen.getByRole('heading', { name: /app/ })).toHaveFocus());
  });

  test('a page that finds out later what went wrong also starts at its title', async () => {
    const read = () => new Promise<Account>((_, fail) => setTimeout(() => fail(new Error()), 20));
    await open('/settings/two-step', ACCOUNT, { read });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Two-step sign-in' })).toHaveFocus());
  });

  test('a wrong code can be corrected', async () => {
    await open('/settings/two-step', ACCOUNT, { switchOnTwoSteps: async () => 'wrong' });
    await press('Set it up');
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    expect(await screen.findByRole('alert')).toHaveTextContent('That’s not the code.');
    expect(screen.getByRole('button', { name: 'Switch it on' })).toBeEnabled();
  });

  test('someone who started again in another tab can start here too', async () => {
    await open('/settings/two-step', ACCOUNT, { switchOnTwoSteps: async () => 'replaced' });
    await press('Set it up');
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    expect(await screen.findByRole('alert')).toHaveTextContent('You started again in another tab');
    expect(screen.queryByText('JBSW Y3DP EHPK 3PXP')).not.toBeInTheDocument();
    await press('Set it up');
    expect(await screen.findByLabelText('The six digits')).toHaveValue('');
  });

  test('long after the sign-in, the settings ask who it is first', async () => {
    const { path } = await open('/settings/sign-in', { ...ACCOUNT, hasJustSignedIn: false });
    await press('Add an authenticator');
    const dialog = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(dialog.getByText(/ten minutes to add an authenticator app/)).toBeInTheDocument();
    expect(path()).toBe('/settings/sign-in');
  });

  test.each([
    ['too-long-ago', /ten minutes/],
    [new Error(), /connection/],
  ])('says why it can’t start: %s', async (answer, words) => {
    const startTwoSteps = vi.fn(async () => {
      if (answer instanceof Error) throw answer;
      return 'too-long-ago' as const;
    });
    await open('/settings/two-step', ACCOUNT, { startTwoSteps });
    await press('Set it up');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
  });

  test.each<[string, Account]>([
    ['a guest', { ...ACCOUNT, learner: null, waysToSignIn: [] }],
    ['someone who has it', PROTECTED],
  ])('%s gets to the settings', async (_, account) => {
    const { path } = await open('/settings/two-step', account);
    await waitFor(() => expect(path()).toBe('/settings'));
  });
});

describe('switching it off', () => {
  test('only after a question', async () => {
    const { service } = await open('/settings/sign-in', PROTECTED);
    await press('Switch off two-step sign-in');
    await press('Keep it on');
    expect(service.switchOffTwoSteps).not.toHaveBeenCalled();
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    expect(service.switchOffTwoSteps).toHaveBeenCalledExactlyOnceWith(ONA);
    expect(await screen.findByRole('button', { name: 'Add an authenticator' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });

  test('it’s off when the account was read again on the way', async () => {
    let finish = () => {};
    const switchOffTwoSteps = () => new Promise<'off'>((done) => (finish = () => done('off')));
    const { service } = await open('/settings/sign-in', PROTECTED, { switchOffTwoSteps });
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    vi.mocked(service.read).mockResolvedValue({ ...PROTECTED });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    await act(async () => finish());
    expect(await screen.findByRole('button', { name: 'Add an authenticator' })).toBeInTheDocument();
  });

  test('it’s on again when another tab switched it on', async () => {
    const { service } = await open('/settings/sign-in', PROTECTED);
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    await screen.findByRole('button', { name: 'Add an authenticator' });
    vi.mocked(service.read).mockResolvedValue({ ...PROTECTED });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(await screen.findByRole('button', { name: 'Switch off two-step sign-in' })).toBeInTheDocument();
  });

  test('long after the sign-in, it asks who it is', async () => {
    await open('/settings/sign-in', PROTECTED, { switchOffTwoSteps: async () => 'too-long-ago' });
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    expect(await screen.findByText(/ten minutes to switch it off/)).toBeInTheDocument();
  });

  test('it stays when it’s the only key of someone with a role', async () => {
    await open(
      '/settings/sign-in',
      { ...PROTECTED, hasRole: true },
      { switchOffTwoSteps: async () => 'last-key' },
    );
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    const dialog = await screen.findByRole('dialog', { name: 'This is your only key' });
    expect(dialog).toHaveTextContent('Add a passkey first.');
  });

  test('someone with a role can’t show who they are with Google after it', async () => {
    const member = { ...PROTECTED, hasRole: true, hasJustSignedIn: false };
    await open('/settings/sign-in', member);
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    await press('Add an authenticator');
    const dialog = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(dialog.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
  });

  test('without a connection, it stays on', async () => {
    await open('/settings/sign-in', PROTECTED, { switchOffTwoSteps: vi.fn().mockRejectedValue(new Error()) });
    await press('Switch off two-step sign-in');
    await press('Switch it off');
    expect(await screen.findByRole('alert')).toHaveTextContent(/connection/);
  });
});
