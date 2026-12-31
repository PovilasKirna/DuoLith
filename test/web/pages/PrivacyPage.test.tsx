import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import type { Account } from '@/app/services';

const LEARNER = '01a2c310-fc40-7a0b-a501-315501960732';
const GUEST: Account = {
  learner: LEARNER,
  waysToSignIn: [],
  hasJustSignedIn: false,
  isOfferDue: false,
  hasTwoSteps: false,
  hasRole: false,
  needsSecondStep: false,
  offered: ['google', 'email', 'passkey'],
};
const OWNER: Account = { ...GUEST, waysToSignIn: [{ way: 'google', address: 'ona@example.com' }] };

const open = (account: Account) =>
  renderAt('/settings', {
    done: ['raides-1'],
    progress: { learner: LEARNER },
    account: fakeAccount(account).service,
    wide: true,
  });

test('is a page of its own, without the tabs, and goes back to where the link was', async () => {
  const { path } = await open(GUEST);
  await userEvent.click(await screen.findByRole('link', { name: 'What we save' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'What we save' })).toHaveFocus();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  expect(screen.queryByText('Words to review')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/settings'));
});

test('goes to the first page when nothing was open before', async () => {
  const { path } = await renderAt('/privacy');
  await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
  await waitFor(() => expect(path()).toBe('/'));
});

test('says by which number a guest can be erased', async () => {
  await renderAt('/privacy', { progress: { learner: LEARNER }, account: fakeAccount(GUEST).service });
  expect(await screen.findByText(LEARNER)).toBeInTheDocument();
});

test('someone with an account needs no number', async () => {
  const { service } = fakeAccount(OWNER);
  await renderAt('/privacy', { progress: { learner: LEARNER }, account: service });
  await waitFor(() => expect(service.read).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByText(LEARNER)).not.toBeInTheDocument();
});

test('is found before the first question, when there is no number yet', async () => {
  await renderAt('/');
  expect(await screen.findByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  cleanup();
  await renderAt('/privacy');
  expect(await screen.findByRole('heading', { level: 1, name: 'What we save' })).toBeInTheDocument();
  expect(screen.queryByText(/this number instead/)).not.toBeInTheDocument();
});
