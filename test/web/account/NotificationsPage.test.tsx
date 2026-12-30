import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { Account, AccountService, EmailChoices, ReminderEmails } from '@/app/services';

const ONA = '01a2c310-fc40-7a0b-a501-315501960732';
const ACCOUNT: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'email', 'passkey'],
};
const GUEST: Account = { ...ACCOUNT, learner: null, waysToSignIn: [] };
const OFF: EmailChoices = { streakReminder: false, weeklySummary: false, beenAway: false };

const theSwitch = (name: string) => screen.findByRole('switch', { name: new RegExp(`^${name}`) });
const comeBack = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));

async function open(
  options: Partial<AccountService> = {},
  account = ACCOUNT,
  path = '/settings/notifications',
) {
  const { service } = fakeAccount(account, options);
  const progress = { learner: account.learner };
  return { service, ...(await renderAt(path, { done: ['raides-1'], progress, account: service })) };
}

test('from the settings, each change is saved at once', async () => {
  const { service, path } = await open({}, ACCOUNT, '/settings');
  await userEvent.click(await screen.findByRole('link', { name: /^Notifications/ }));
  expect(await screen.findByText('ona@example.com')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Notifications' })).toHaveFocus());
  for (const one of screen.getAllByRole('switch')) expect(one).not.toBeChecked();

  await userEvent.click(await theSwitch('Streak reminder'));
  expect(await theSwitch('Streak reminder')).toBeChecked();
  expect(service.saveEmails).toHaveBeenLastCalledWith(ONA, { streakReminder: true });
  await userEvent.click(await theSwitch('After a break'));
  expect(service.saveEmails).toHaveBeenLastCalledWith(ONA, { beenAway: true });
  await userEvent.click(await theSwitch('Streak reminder'));
  expect(service.saveEmails).toHaveBeenLastCalledWith(ONA, { streakReminder: false });
  expect(await theSwitch('After a break')).toBeChecked();

  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/settings'));
});

test('a change that can’t be saved goes back, and says so', async () => {
  const { service } = await open();
  await userEvent.click(await theSwitch('Weekly summary'));
  vi.mocked(service.saveEmails).mockRejectedValueOnce(new Error());
  await userEvent.click(await theSwitch('Streak reminder'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/connection/);
  expect(await theSwitch('Streak reminder')).not.toBeChecked();
  expect(await theSwitch('Weekly summary')).toBeChecked();

  await userEvent.click(await theSwitch('Streak reminder'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(await theSwitch('Streak reminder')).toBeChecked();
});

test('two quick changes, and only the first can’t be saved', async () => {
  let fail = () => {};
  let save = (_: ReminderEmails) => {};
  const { service } = await open();
  vi.mocked(service.saveEmails)
    .mockReturnValueOnce(new Promise((_, reject) => (fail = () => reject(new Error()))))
    .mockReturnValueOnce(new Promise((done) => (save = done)));
  await userEvent.click(await theSwitch('Streak reminder'));
  await userEvent.click(await theSwitch('Weekly summary'));
  await act(async () => fail());
  expect(screen.getByRole('alert')).toHaveTextContent(/connection/);
  await act(async () => save({ address: 'ona@example.com', choices: { ...OFF, weeklySummary: true } }));
  expect(await theSwitch('Streak reminder')).not.toBeChecked();
  expect(await theSwitch('Weekly summary')).toBeChecked();
  expect(screen.getByRole('alert')).toBeInTheDocument();
});

test('one that a link has switched off meanwhile stays off', async () => {
  const emails = (choices: EmailChoices): ReminderEmails => ({ address: 'ona@example.com', choices });
  const readEmails = vi.fn<AccountService['readEmails']>(async () =>
    emails({ ...OFF, streakReminder: true }),
  );
  await open({ readEmails });
  expect(await theSwitch('Streak reminder')).toBeChecked();
  readEmails.mockResolvedValue(emails(OFF));
  await comeBack();
  await waitFor(async () => expect(await theSwitch('Streak reminder')).not.toBeChecked());

  // What was read before a change is old.
  let answer = (_: ReminderEmails) => {};
  readEmails.mockReturnValue(new Promise((done) => (answer = done)));
  await comeBack();
  await userEvent.click(await theSwitch('After a break'));
  await act(async () => answer(emails(OFF)));
  expect(await theSwitch('After a break')).toBeChecked();
});

test('also when someone changes another one before the page knows', async () => {
  const { service } = await open({
    readEmails: async () => ({ address: 'ona@example.com', choices: { ...OFF, streakReminder: true } }),
  });
  expect(await theSwitch('Streak reminder')).toBeChecked();
  // The answer comes from the server, where the link has switched it off.
  await userEvent.click(await theSwitch('Weekly summary'));
  expect(service.saveEmails).toHaveBeenLastCalledWith(ONA, { weeklySummary: true });
  await waitFor(async () => expect(await theSwitch('Streak reminder')).not.toBeChecked());
  expect(await theSwitch('Weekly summary')).toBeChecked();
});

test('someone who comes from an email signs in first, and comes back here', async () => {
  const { service, path } = await open({}, GUEST);
  await userEvent.click(await screen.findByRole('link', { name: 'Continue with email' }));
  expect(path()).toBe('/sign-in');
  await userEvent.click(await screen.findByRole('button', { name: 'Use a passkey' }));
  expect(service.open).toHaveBeenLastCalledWith('/settings/notifications');
});

test('Google leads back here too', async () => {
  const { service } = await open({}, GUEST);
  await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
  expect(service.signIn).toHaveBeenCalledWith('/signed-in?from=notifications', undefined);
});

test('after signing in, the page opens', async () => {
  const { path } = await open({}, ACCOUNT, '/signed-in?from=notifications');
  await waitFor(() => expect(path()).toBe('/settings/notifications'));
});

test('nobody can switch on what has nowhere to go', async () => {
  await open({ readEmails: async () => ({ address: null, choices: OFF }) });
  expect(await screen.findByRole('link', { name: 'Go to the settings' })).toBeInTheDocument();
  expect(screen.queryByRole('switch')).not.toBeInTheDocument();
});

test('without a connection, it says so', async () => {
  await open({ readEmails: () => Promise.reject(new Error()) });
  expect(await screen.findByText(/no connection right now/)).toBeInTheDocument();
});

test.each(['readEmails', 'saveEmails'] as const)(
  'when another tab has signed out, the app loads again: %s',
  async (name) => {
    const { service } = await open({ [name]: async () => 'signed-out' });
    if (name === 'saveEmails') await userEvent.click(await theSwitch('Streak reminder'));
    await waitFor(() => expect(service.open).toHaveBeenCalledExactlyOnceWith('/settings'));
  },
);

test('the app says where it is open, also when someone comes back to it', async () => {
  const { service } = await open({}, ACCOUNT, '/words');
  expect(service.tellTimeZone).toHaveBeenLastCalledWith(ONA);
  const before = vi.mocked(service.tellTimeZone).mock.calls.length;
  await comeBack();
  expect(service.tellTimeZone).toHaveBeenCalledTimes(before + 1);
});
