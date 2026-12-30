import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { justSent, saveSentCode } from '@/account/sentCode';
import { type Account, type AccountService, UnsavedAnswers } from '@/app/services';

const GUEST: Account = {
  learner: null,
  waysToSignIn: [],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'email'],
};

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.useRealTimers());

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const code = () => screen.getByLabelText('The six digits');

async function open(
  options: Partial<AccountService> = {},
  account: Account | null = GUEST,
  path = '/sign-in',
) {
  const { service } = fakeAccount(account, options);
  const page = await renderAt(path, { account: service });
  return { service, ...page };
}

async function askForCode(email = 'ona@example.com') {
  const field = await screen.findByLabelText('Your email address');
  await userEvent.clear(field);
  await userEvent.type(field, `${email}{Enter}`);
}

test('the last digit signs in, and the app opens again where they were', async () => {
  const { service } = await open({}, GUEST, '/sign-in?from=settings');
  await askForCode();
  expect(service.sendCode).toHaveBeenCalledExactlyOnceWith('ona@example.com');
  expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  await waitFor(() => expect(code()).toHaveFocus());

  await userEvent.paste('012 345');
  expect(service.checkCode).toHaveBeenCalledExactlyOnceWith({
    email: 'ona@example.com',
    code: '012345',
    mayCreate: false,
  });
  expect(await screen.findByRole('heading', { name: 'You’re signed in' })).toBeInTheDocument();
  expect(service.open).toHaveBeenCalledExactlyOnceWith('/signed-in?from=settings');
  expect(sessionStorage).toHaveLength(0);
});

test('someone new says so before there is an account', async () => {
  const checkCode = vi.fn<AccountService['checkCode']>(async ({ mayCreate }) => ({
    result: mayCreate ? 'signed-in' : 'no-account',
  }));
  const { service } = await open({ checkCode });
  await askForCode();
  await userEvent.type(code(), '012345');
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Are you new here?' })).toHaveFocus());
  expect(screen.getByText(/If you used Google the last time/)).toBeInTheDocument();
  expect(service.open).not.toHaveBeenCalled();

  await press('Make a new account');
  expect(checkCode).toHaveBeenLastCalledWith({ email: 'ona@example.com', code: '012345', mayCreate: true });
  expect(service.open).toHaveBeenCalledExactlyOnceWith('/signed-in');
});

test('a wrong code can be typed again, until it has ended', async () => {
  const checkCode = vi
    .fn<AccountService['checkCode']>()
    .mockResolvedValueOnce({ result: 'wrong', triesLeft: 1 })
    .mockResolvedValueOnce({ result: 'ended' });
  await open({ checkCode });
  await askForCode();
  await userEvent.type(code(), '111111');
  expect(await screen.findByRole('alert')).toHaveTextContent('That’s not the code. 1 try left.');
  expect(code()).toHaveAccessibleDescription(/That’s not the code/);

  // It's selected, so the next one can be typed or pasted over it.
  await userEvent.paste('222 222');
  expect(await screen.findByRole('alert')).toHaveTextContent('doesn’t work any more');
});

test('a code that has ended while they were asked if they are new brings them back', async () => {
  const checkCode = vi
    .fn<AccountService['checkCode']>()
    .mockResolvedValueOnce({ result: 'no-account' })
    .mockResolvedValueOnce({ result: 'ended' });
  await open({ checkCode });
  await askForCode();
  await userEvent.type(code(), '111111');
  await userEvent.click(await screen.findByRole('button', { name: 'Make a new account' }));
  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('doesn’t work any more');
});

test('a phone that closed the page meanwhile still asks for the code', async () => {
  await open();
  await askForCode();
  document.body.innerHTML = '';
  await open();
  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  expect(screen.getByText('ona@example.com')).toBeInTheDocument();
});

test('the next code has to wait a minute', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { service } = await open();
  const field = await screen.findByLabelText('Your email address');
  fireEvent.change(field, { target: { value: 'ona@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
  expect(await screen.findByRole('button', { name: /^Send a new code in/ })).toBeDisabled();
  act(() => vi.advanceTimersByTime(60_000));
  // On a busy computer, the page starts to count only after this jump, and then needs another second.
  fireEvent.click(await screen.findByRole('button', { name: 'Send a new code' }, { timeout: 3000 }));
  expect(await screen.findByRole('button', { name: /^Send a new code in/ })).toBeDisabled();
  expect(service.sendCode).toHaveBeenCalledTimes(2);
});

test('going back and asking again too soon goes on with the code from before', async () => {
  const sendCode = vi
    .fn<AccountService['sendCode']>()
    .mockResolvedValueOnce('sent')
    .mockResolvedValueOnce({ wait: 40 })
    .mockResolvedValueOnce({ wait: 7200 });
  await open({ sendCode });
  await askForCode();
  await press('Back');
  await press('Email me a code');
  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();

  await press('Back');
  await askForCode('jonas@example.com');
  expect(await screen.findByRole('alert')).toHaveTextContent('You can get another one in 2 hours.');
});

test('a code that has ended doesn’t come back, and the next one still has to wait', async () => {
  const sendCode = vi
    .fn<AccountService['sendCode']>()
    .mockResolvedValueOnce('sent')
    .mockResolvedValueOnce({ wait: 40 });
  await open({ sendCode, checkCode: async () => ({ result: 'ended' }) });
  await askForCode();
  await userEvent.type(code(), '111111');
  expect(await screen.findByRole('alert')).toHaveTextContent('doesn’t work any more');
  expect(screen.getByRole('button', { name: /^Send a new code in/ })).toBeDisabled();
  expect(sessionStorage).toHaveLength(0);

  await press('Back');
  await press('Email me a code');
  expect(await screen.findByRole('alert')).toHaveTextContent('You can get another one in 40 s.');
  expect(screen.getByLabelText('Your email address')).toHaveValue('ona@example.com');
});

test.each([
  ['no-address' as const, 'This isn’t an email address'],
  ['not-sent' as const, 'We couldn’t send the email'],
])('when the answer is "%s" it says so', async (answer, text) => {
  await open({ sendCode: vi.fn(async () => answer) });
  await askForCode();
  expect(await screen.findByRole('alert')).toHaveTextContent(text);
  expect(screen.getByLabelText('Your email address')).toHaveAccessibleDescription(new RegExp(text));
});

test('nobody goes back while their code is checked', async () => {
  let answer = (_: { result: 'wrong'; triesLeft: number }) => {};
  const checkCode = vi.fn<AccountService['checkCode']>(
    () =>
      new Promise((done) => {
        answer = done;
      }),
  );
  await open({ checkCode });
  await askForCode();
  await userEvent.type(code(), '111111');
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  // The field can only be read by now, but pasting would still get through.
  await userEvent.paste('222222');
  fireEvent.paste(code(), { clipboardData: { getData: () => '222222' } });
  expect(checkCode).toHaveBeenCalledOnce();
  await act(async () => answer({ result: 'wrong', triesLeft: 4 }));
  await press('Back');
  expect(screen.getByLabelText('Your email address')).toBeValid();
});

test('nobody makes a new account before we know the other ways to sign in', async () => {
  let found = (_: Account) => {};
  const read = () =>
    new Promise<Account>((done) => {
      found = done;
    });
  saveSentCode(justSent('ona@example.com'));
  await open({ read, checkCode: async () => ({ result: 'no-account' }) });
  await userEvent.type(code(), '012345');
  const create = await screen.findByRole('button', { name: 'Make a new account' });
  expect(create).toBeDisabled();
  await act(async () => found(GUEST));
  expect(create).toBeEnabled();
  expect(screen.getByText(/If you used Google the last time/)).toBeInTheDocument();
});

test('Google and the email don’t get in each other’s way', async () => {
  let fail = () => {};
  const signIn = vi.fn(
    () =>
      new Promise<void>((_, failed) => {
        fail = () => failed(new Error());
      }),
  );
  const checkCode = vi
    .fn<AccountService['checkCode']>()
    .mockResolvedValueOnce({ result: 'no-account' })
    .mockReturnValueOnce(new Promise(() => {}));
  await open({ signIn, checkCode });
  await userEvent.type(await screen.findByLabelText('Your email address'), 'ona@example.com');
  await press('Continue with Google');
  expect(screen.getByRole('button', { name: 'Email me a code' })).toBeDisabled();
  await act(async () => fail());
  expect(screen.getByRole('alert')).toHaveTextContent('no connection');

  await press('Email me a code');
  await userEvent.type(code(), '012345');
  expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await press('Continue with Google');
  expect(screen.getByRole('button', { name: 'Make a new account' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  await act(async () => fail());
  await press('Make a new account');
  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
});

test('the way to the email waits while Google opens', async () => {
  let fail = () => {};
  const signIn = () =>
    new Promise<void>((_, failed) => {
      fail = () => failed(new Error());
    });
  await open({ signIn }, GUEST, '/settings');
  expect(await screen.findByRole('link', { name: 'Continue with email' })).toBeInTheDocument();
  await press('Continue with Google');
  expect(screen.queryByRole('link', { name: 'Continue with email' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Continue with email' })).toBeDisabled();
  await act(async () => fail());
  expect(screen.getByRole('link', { name: 'Continue with email' })).toBeInTheDocument();
});

test('without a connection nothing is lost', async () => {
  const sendCode = vi
    .fn<AccountService['sendCode']>()
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue('sent');
  const checkCode = vi
    .fn<AccountService['checkCode']>()
    .mockRejectedValueOnce(new Error())
    .mockResolvedValue({ result: 'signed-in' });
  const { service } = await open({ sendCode, checkCode });
  await askForCode();
  expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
  await press('Email me a code');
  await userEvent.type(code(), '012345');
  expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
  await press('Sign in');
  expect(service.open).toHaveBeenCalledOnce();
});

test('answers that are only in this page keep the code from being used, and it says so', async () => {
  await open({ checkCode: vi.fn().mockRejectedValue(new UnsavedAnswers()) });
  await askForCode();
  await userEvent.type(code(), '012345');
  expect(await screen.findByRole('alert')).toHaveTextContent('Your last answers aren’t saved yet');
});

test.each([
  ['only Google is set up', { ...GUEST, offered: ['google'] }, ['Back', 'Continue with Google']],
  ['only email is set up', { ...GUEST, offered: ['email'] }, ['Back', 'Email me a code']],
  ['nothing is set up', { ...GUEST, offered: [] }, ['Back']],
  ['there is no connection', null, ['Back']],
])('when %s it shows what works', async (_, account, buttons) => {
  await open({}, account);
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  expect(
    screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent),
  ).toEqual(buttons);
});

test('is found on the first page', async () => {
  const { path } = await open({}, GUEST, '/welcome');
  await userEvent.click(await screen.findByRole('link', { name: 'Sign in' }));
  expect(path()).toBe('/sign-in');
});
