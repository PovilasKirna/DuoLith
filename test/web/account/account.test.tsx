import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, cleanup, configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { type Account, type AccountService, type LeaveResult, UnsavedAnswers } from '@/app/services';
import { PROGRESS_KEY } from '@/engine/progress-store';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const GUEST: Account = {
  learner: null,
  waysToSignIn: [],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google'],
};
const ACCOUNT: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  hasJustSignedIn: true,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google'],
};

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const settings = (service: AccountService, { wide = false } = {}) =>
  renderAt('/settings', { done: ['raides-1'], progress: { learner: ONA }, account: service, wide });

const signingIn = (service: AccountService) =>
  renderAt('/settings/sign-in', { done: ['raides-1'], progress: { learner: ONA }, account: service });

describe('in the settings', () => {
  test('a guest can sign in, and comes back to the same page', async () => {
    const { service } = fakeAccount(GUEST);
    await settings(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(service.signIn).toHaveBeenCalledExactlyOnceWith('/signed-in?from=settings', undefined);
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  test('a guest can choose email, and comes back to the same page', async () => {
    const { path } = await settings(fakeAccount({ ...GUEST, offered: ['google', 'email'] }).service);
    const link = await screen.findByRole('link', { name: 'Continue with email' });
    expect(link).toHaveAttribute('href', '/sign-in?from=settings');
    await userEvent.click(link);
    expect(path()).toBe('/sign-in');
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(path()).toBe('/settings');
  });

  test('without a connection, the button says so and works again', async () => {
    const { service } = fakeAccount(GUEST, { signIn: vi.fn().mockRejectedValue(new Error()) });
    await settings(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no connection');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  });

  test('there’s no button for a way that isn’t set up', async () => {
    const { service } = fakeAccount({ ...GUEST, offered: [] });
    await settings(service);
    await waitFor(() => expect(service.read).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
  });

  test('an account shows its address, and signing out leads to the first page', async () => {
    const { service } = fakeAccount(ACCOUNT);
    const { path } = await settings(service);
    expect(await screen.findByText('ona@example.com')).toBeInTheDocument();
    await press('Sign out');
    expect(service.leave).toHaveBeenCalledExactlyOnceWith({ learner: ONA });
    await waitFor(() => expect(path()).not.toBe('/settings'));
  });

  test('the ways to sign in are one page further, and back leads to the settings', async () => {
    const { path } = await settings(fakeAccount(ACCOUNT).service);
    const link = await screen.findByRole('link', { name: /^Signing in/ });
    expect(screen.queryByRole('button', { name: 'Delete account' })).not.toBeInTheDocument();
    await userEvent.click(link);
    expect(await screen.findByRole('heading', { name: 'Signing in' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Delete account' })).toBeInTheDocument();
    await press('Back');
    await waitFor(() => expect(path()).toBe('/settings'));
  });

  test('a guest who opens the page about signing in gets to the settings', async () => {
    const { path } = await signingIn(fakeAccount(GUEST).service);
    expect(await screen.findByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(path()).toBe('/settings');
  });

  test('without a connection, the page about signing in says so', async () => {
    await signingIn(fakeAccount(null).service);
    expect(await screen.findByText(/can’t be shown without a connection/)).toBeInTheDocument();
  });

  test('nobody sees the address of someone whose progress isn’t here yet', async () => {
    const { service } = fakeAccount({ ...ACCOUNT, learner: 'someone-else' });
    await settings(service);
    await waitFor(() => expect(service.read).toHaveBeenCalled());
    expect(screen.queryByText('ona@example.com')).not.toBeInTheDocument();
  });

  test('signing out asks first when something would be lost', async () => {
    const leave = vi.fn(async (): Promise<LeaveResult> => 'unsent');
    const { service } = fakeAccount(ACCOUNT, { leave });
    await settings(service);
    await screen.findByText('ona@example.com');
    await press('Sign out');
    await userEvent.click(await screen.findByRole('button', { name: 'Stay signed in' }));
    expect(leave).toHaveBeenCalledTimes(1);
    await press('Sign out');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out anyway' }));
    expect(leave).toHaveBeenLastCalledWith({ learner: ONA, isForced: true });
  });

  test('deleting asks first, and needs a recent sign-in', async () => {
    const leave = vi.fn(async (): Promise<LeaveResult> => 'sign-in-again');
    const { service } = fakeAccount(ACCOUNT, { leave });
    await signingIn(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));
    expect(screen.getByRole('dialog', { name: 'Delete your account?' })).toBeInTheDocument();
    await press('Keep my account');
    expect(leave).not.toHaveBeenCalled();

    await press('Delete account');
    await press('Delete account');
    expect(leave).toHaveBeenCalledExactlyOnceWith({ learner: ONA, isDeleting: true });
    const again = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    await userEvent.click(again.getByRole('button', { name: 'Continue with Google' }));
    expect(service.signIn).toHaveBeenCalledWith('/signed-in?from=signing-in', undefined);
  });

  test('signing in again is offered in the way that this account has', async () => {
    const leave = vi.fn(async (): Promise<LeaveResult> => 'sign-in-again');
    const byEmail = {
      ...ACCOUNT,
      waysToSignIn: [{ way: 'email', address: 'ona@example.com' }],
      offered: ['google', 'email'],
    };
    await signingIn(fakeAccount(byEmail, { leave }).service);
    expect(await screen.findByText('Email')).toBeInTheDocument();
    await press('Delete account');
    await press('Delete account');
    const again = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(again.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
    await userEvent.click(again.getByRole('link', { name: 'Continue with email' }));
    expect(await screen.findByLabelText('Your email address')).toHaveValue('ona@example.com');
  });

  test('only someone with a role sees the way to the admin panel', async () => {
    await settings(fakeAccount({ ...ACCOUNT, hasRole: true }).service);
    expect(await screen.findByRole('link', { name: /^Admin/ })).toHaveAttribute('href', '/admin');
    cleanup();
    await settings(fakeAccount(ACCOUNT).service);
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Admin/ })).not.toBeInTheDocument();
  });

  test('on a computer, the way to the admin panel is in the menu instead', async () => {
    const open = (hasRole: boolean) => settings(fakeAccount({ ...ACCOUNT, hasRole }).service, { wide: true });
    const menu = () => within(screen.getByRole('navigation', { name: 'Main' }));
    await open(true);
    expect(await menu().findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Admin/ })).toHaveLength(1);
    cleanup();
    await open(false);
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Admin/ })).not.toBeInTheDocument();
  });

  test.each<[string, () => Promise<Account>]>([
    ['it couldn’t find out who someone is', () => Promise.reject(new Error())],
    ['someone has just been given a role', async () => ACCOUNT],
  ])('a minute later, the menu asks again on the next page, after %s', async (_, first) => {
    const { service } = fakeAccount({ ...ACCOUNT, hasRole: true });
    vi.mocked(service.read).mockImplementationOnce(first);
    const { go } = await renderAt('/words', {
      done: ['raides-1'],
      progress: { learner: ONA },
      account: service,
      wide: true,
    });
    await waitFor(() => expect(service.read).toHaveBeenCalledOnce());
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await go('/practise');
    expect(await screen.findByRole('link', { name: 'Admin' })).toBeInTheDocument();
    vi.mocked(Date.now).mockRestore();
  });

  test('what the server said while the app loaded is there from the start, without asking again', async () => {
    const { service } = fakeAccount(ACCOUNT, { read: vi.fn(() => new Promise<never>(() => {})) });
    const atStart = { ...ACCOUNT, hasRole: true };
    await renderAt('/settings', { progress: { learner: ONA }, account: service, atStart, wide: true });
    expect(screen.getByText('ona@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(service.read).not.toHaveBeenCalled();
  });

  test('an answer that took longer than the app waited still counts, without asking again', async () => {
    const { service } = fakeAccount(ACCOUNT);
    let answer = (_: Account) => {};
    const reading = new Promise<Account>((resolve) => {
      answer = resolve;
    });
    await renderAt('/settings', { progress: { learner: ONA }, account: service, reading });
    expect(screen.queryByText('ona@example.com')).not.toBeInTheDocument();
    await act(async () => answer(ACCOUNT));
    expect(screen.getByText('ona@example.com')).toBeInTheDocument();
    expect(service.read).not.toHaveBeenCalled();
  });

  test('in development, where effects run twice, it isn’t asked for twice either', async () => {
    configure({ reactStrictMode: true });
    const { service } = fakeAccount(ACCOUNT);
    const reading = Promise.resolve(ACCOUNT);
    await renderAt('/settings', { progress: { learner: ONA }, account: service, reading });
    configure({ reactStrictMode: false });
    expect(await screen.findByText('ona@example.com')).toBeInTheDocument();
    expect(service.read).not.toHaveBeenCalled();
  });

  test('the menu and the pages share one answer', async () => {
    const { service } = fakeAccount({ ...ACCOUNT, hasRole: true });
    const { go } = await settings(service, { wide: true });
    await screen.findByRole('link', { name: 'Admin' });
    await go('/settings/sign-in');
    expect(screen.getByText('ona@example.com')).toBeInTheDocument();
    expect(service.read).toHaveBeenCalledOnce();
  });

  test('nobody is asked without a connection, and as soon as it’s back they are', async () => {
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { service } = fakeAccount(ACCOUNT);
    await settings(service);
    expect(await screen.findByText(/can’t be shown without a connection/)).toBeInTheDocument();
    expect(service.read).not.toHaveBeenCalled();
    onLine.mockRestore();
    act(() => void dispatchEvent(new Event('online')));
    expect(await screen.findByText('ona@example.com')).toBeInTheDocument();
  });

  test('the only admin is told why they can’t delete their account', async () => {
    const leave = vi.fn(async (): Promise<LeaveResult> => 'last-admin');
    await signingIn(fakeAccount({ ...ACCOUNT, hasRole: true }, { leave }).service);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));
    await press('Delete account');
    const dialog = await screen.findByRole('dialog', { name: 'You’re the only admin' });
    expect(dialog).toHaveTextContent('Make someone else an admin first.');
    await press('OK');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('without a way to sign in again, deleting has to wait', async () => {
    const leave = vi.fn(async (): Promise<LeaveResult> => 'sign-in-again');
    await signingIn(fakeAccount({ ...ACCOUNT, offered: [] }, { leave }).service);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));
    await press('Delete account');
    expect(await screen.findByRole('dialog', { name: 'Is it you?' })).toHaveTextContent('try again later');
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
  });

  test('coming back shows who has signed in in another tab, and stays without a connection', async () => {
    const { service } = fakeAccount(GUEST);
    await settings(service);
    await screen.findByRole('button', { name: 'Continue with Google' });
    const comeBack = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));
    vi.mocked(service.read).mockResolvedValueOnce(ACCOUNT);
    await comeBack();
    expect(screen.getByText('ona@example.com')).toBeInTheDocument();
    vi.mocked(service.read).mockRejectedValueOnce(new Error('No connection'));
    await comeBack();
    expect(screen.getByText('ona@example.com')).toBeInTheDocument();
  });

  test('answers that are only in this page keep it from closing, and it says so', async () => {
    const { service } = fakeAccount(GUEST, { signIn: vi.fn().mockRejectedValue(new UnsavedAnswers()) });
    await settings(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your last answers aren’t saved yet');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
  });

  test('going back from Google makes the button work again', async () => {
    await settings(fakeAccount(GUEST).service);
    const button = await screen.findByRole('button', { name: 'Continue with Google' });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    act(() => void dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));
    expect(button).toBeEnabled();
  });

  test('without a connection, it says that the account can’t be shown', async () => {
    await settings(fakeAccount(null).service);
    expect(await screen.findByText(/can’t be shown without a connection/)).toBeInTheDocument();
  });
});

describe('adding another way to sign in', () => {
  const BOTH = ['google', 'email'];
  const byGoogle: Account = { ...ACCOUNT, offered: BOTH };
  const byEmail: Account = { ...byGoogle, waysToSignIn: [{ way: 'email', address: 'ona@example.org' }] };

  test('Google goes to the account that is on the screen', async () => {
    const { service } = fakeAccount(byEmail);
    await signingIn(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Add Google' }));
    expect(service.signIn).toHaveBeenCalledExactlyOnceWith('/settings/sign-in', ONA);
    expect(screen.queryByRole('button', { name: 'Add your email' })).not.toBeInTheDocument();
  });

  test('an address gets a code, and then the settings show it', async () => {
    const { service } = fakeAccount(byGoogle);
    const { path } = await signingIn(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Add your email' }));
    expect(path()).toBe('/settings/email');
    await userEvent.type(await screen.findByLabelText('Your email address'), 'ona@example.org{Enter}');
    vi.mocked(service.read).mockResolvedValue({
      ...byGoogle,
      waysToSignIn: [...byEmail.waysToSignIn, ...byGoogle.waysToSignIn],
    });
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    expect(service.addEmail).toHaveBeenCalledExactlyOnceWith({
      email: 'ona@example.org',
      code: '012345',
      learner: ONA,
    });
    await waitFor(() => expect(path()).toBe('/settings/sign-in'));
    expect(await screen.findByText('ona@example.org')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add (Google|your email)$/ })).not.toBeInTheDocument();
    expect(service.checkCode).not.toHaveBeenCalled();
    expect(sessionStorage).toHaveLength(0);
  });

  test.each([
    ['taken', 'an account of its own', 0],
    ['too-long-ago', 'sign in again first', 1],
  ] as const)('when it’s %s, the page says so', async (result, words, codesLeft) => {
    sessionStorage.clear();
    const { service } = fakeAccount(byGoogle, { addEmail: vi.fn(async () => ({ result })) });
    await renderAt('/settings/email', { progress: { learner: ONA }, account: service });
    await userEvent.type(await screen.findByLabelText('Your email address'), 'ona@example.org{Enter}');
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
    expect(screen.getByLabelText('Your email address')).toHaveValue('ona@example.org');
    expect(sessionStorage).toHaveLength(codesLeft);
    sessionStorage.clear();
  });

  test('a code doesn’t follow when another tab signs in as someone else', async () => {
    const jonas = '01a2c310-fc40-7a0b-a501-315501960733';
    sessionStorage.clear();
    const { service } = fakeAccount(byGoogle);
    await renderAt('/settings/email', { progress: { learner: ONA }, account: service });
    await userEvent.type(await screen.findByLabelText('Your email address'), 'ona@example.org{Enter}');
    expect(await screen.findByLabelText('The six digits')).toBeInTheDocument();
    cleanup();

    // The phone has closed the page meanwhile, and it's still Ona.
    const { progress } = await renderAt('/settings/email', {
      progress: { learner: ONA },
      account: service,
    });
    expect(await screen.findByLabelText('The six digits')).toBeInTheDocument();

    vi.mocked(service.read).mockResolvedValue({ ...byGoogle, learner: jonas });
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress(), learner: jonas }));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PROGRESS_KEY })));
    expect(await screen.findByLabelText('Your email address')).toHaveValue('');
    expect(screen.queryByLabelText('The six digits')).not.toBeInTheDocument();
    sessionStorage.clear();
  });

  test('a code that was used up isn’t asked for again', async () => {
    sessionStorage.clear();
    const { service } = fakeAccount(byGoogle, {
      addEmail: vi.fn(async () => ({ result: 'taken' as const })),
    });
    await renderAt('/settings/email', { progress: { learner: ONA }, account: service });
    await userEvent.type(await screen.findByLabelText('Your email address'), 'ona@example.org{Enter}');
    await userEvent.type(await screen.findByLabelText('The six digits'), '012345');
    await screen.findByRole('alert');
    vi.mocked(service.sendCode).mockResolvedValue({ wait: 40 });
    await press('Email me a code');
    expect(await screen.findByRole('alert')).toHaveTextContent('another one in 40 s');
    expect(screen.queryByLabelText('The six digits')).not.toBeInTheDocument();
  });

  test('closing the question goes back to the button', async () => {
    await signingIn(fakeAccount({ ...byEmail, hasJustSignedIn: false }).service);
    const button = await screen.findByRole('button', { name: 'Add Google' });
    await userEvent.click(button);
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(button).toHaveFocus());
  });

  test('it needs a recent sign-in', async () => {
    const { service } = fakeAccount({ ...byEmail, hasJustSignedIn: false });
    await signingIn(service);
    await userEvent.click(await screen.findByRole('button', { name: 'Add Google' }));
    const again = within(await screen.findByRole('dialog', { name: 'Is it you?' }));
    expect(again.getByRole('link', { name: 'Continue with email' })).toBeInTheDocument();
    expect(again.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
    expect(service.signIn).not.toHaveBeenCalled();
  });

  test('without a connection, the button says so and works again', async () => {
    const { service } = fakeAccount(byGoogle);
    await signingIn(service);
    const button = await screen.findByRole('button', { name: 'Add your email' });
    vi.mocked(service.read).mockRejectedValueOnce(new Error('No connection'));
    await userEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(button).toBeEnabled();
  });

  test('only ways that work here are offered', async () => {
    await signingIn(fakeAccount(ACCOUNT).service);
    await screen.findByText('ona@example.com');
    expect(screen.queryByRole('button', { name: /^Add (Google|your email)$/ })).not.toBeInTheDocument();
  });

  test('a guest who opens the page for the address gets to the settings', async () => {
    const { path } = await renderAt('/settings/email', {
      done: ['raides-1'],
      account: fakeAccount(GUEST).service,
    });
    await waitFor(() => expect(path()).toBe('/settings'));
  });

  test.each([
    ['taken', byEmail, 'This one has its own account'],
    ['too-long-ago', byEmail, 'Google wasn’t added'],
    ['not-added', byEmail, 'Google wasn’t added'],
    // Going back in the browser, after it had worked.
    ['not-added', byGoogle, null],
    ['cancelled', byEmail, null],
  ] as const)('coming back from Google with "%s"', async (problem, account, title) => {
    const { service } = fakeAccount(account, { problem });
    await settings(service);
    await screen.findByText(account.waysToSignIn[0]?.address ?? '');
    if (title) expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
    else expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the question about a guest’s progress', () => {
  test.each([
    ['Add it', true],
    ['Leave it out', false],
  ])('"%s" answers it', async (name, add) => {
    const { service, ask } = fakeAccount(ACCOUNT);
    await settings(service);
    act(() => ask(true));
    await userEvent.click(await screen.findByRole('button', { name }));
    expect(service.answer).toHaveBeenCalledExactlyOnceWith(add);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('an answer that can’t be saved says so and can be given again', async () => {
    const { service, ask } = fakeAccount(ACCOUNT);
    vi.mocked(service.answer).mockRejectedValueOnce(new DOMException('', 'QuotaExceededError'));
    await settings(service);
    act(() => ask(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Add it' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no space left');
    await press('Add it');
    expect(service.answer).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('afterwards the keyboard goes on where it was, or on the page', async () => {
    const { service, ask } = fakeAccount(ACCOUNT);
    await settings(service);
    const link = screen.getByRole('link', { name: 'Words' });
    link.focus();
    act(() => ask(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Add it' }));
    await waitFor(() => expect(link).toHaveFocus());

    link.blur();
    act(() => ask(true));
    await userEvent.click(await screen.findByRole('button', { name: 'Add it' }));
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus());
  });

  test.each(['Not now', 'Close'])('"%s" waits until the app is loaded again', async (name) => {
    const { service, ask } = fakeAccount(ACCOUNT);
    await settings(service);
    act(() => ask(true));
    await userEvent.click(await screen.findByRole('button', { name }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Words' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(service.answer).not.toHaveBeenCalled();
  });

  test('it doesn’t interrupt a lesson', async () => {
    const { service, ask } = fakeAccount(ACCOUNT);
    await renderAt('/lesson/raides-1', { progress: { learner: ONA }, account: service });
    act(() => ask(true));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('coming back from Google', () => {
  test.each([
    ['cancelled', 'You’re not signed in'],
    ['failed', 'Signing in didn’t work'],
  ] as const)('says when it was %s, once', async (problem, title) => {
    await settings(fakeAccount(GUEST, { problem }).service);
    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
    await press('OK');
    await userEvent.click(screen.getByRole('link', { name: 'Words' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('on the front page, the keyboard goes on at the heading', async () => {
    await renderAt('/', { account: fakeAccount(GUEST, { problem: 'failed' }).service });
    await userEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /^Learn Lithuanian/ })).toHaveFocus());
  });

  test('says so after a lesson that they opened too soon', async () => {
    const { service } = fakeAccount(GUEST, { problem: 'failed' });
    const answers: (() => void)[] = [];
    vi.mocked(service.read).mockImplementation(() => new Promise((done) => answers.push(() => done(GUEST))));
    const { go } = await renderAt('/learn/1', { progress: { learner: ONA }, account: service });
    await go('/lesson/raides-1');
    await act(async () => answers.shift()?.());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await go('/words');
    await act(async () => {
      for (const answer of answers) answer();
    });
    expect(screen.getByRole('dialog', { name: 'Signing in didn’t work' })).toBeInTheDocument();
  });

  test('says so without asking again, when the answer came while the app loaded', async () => {
    const { service } = fakeAccount(GUEST, { problem: 'failed' });
    await renderAt('/settings', { progress: { learner: ONA }, account: service, atStart: GUEST });
    expect(await screen.findByRole('dialog', { name: 'Signing in didn’t work' })).toBeInTheDocument();
    expect(service.read).not.toHaveBeenCalled();
  });

  test('says nothing when they are signed in after all', async () => {
    await settings(fakeAccount(ACCOUNT, { problem: 'failed' }).service);
    expect(await screen.findByText('ona@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
