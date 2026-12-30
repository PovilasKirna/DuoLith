import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { Services } from '@/app/services';

const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

async function open(kind: string, result = async () => {}) {
  const switchEmailOff = vi.fn<Services['switchEmailOff']>(result);
  const { go } = await renderAt(`/emails/off/k-3_y/${kind}`, { switchEmailOff });
  return { switchEmailOff, go };
}

/** The page sets it a moment after it shows. */
const waitForTitle = (name: string) =>
  waitFor(() => expect(screen.getByRole('heading', { name })).toHaveFocus());

test.each([
  ['streak', 'Switch off streak reminders?', 'Streak reminders are off'],
  ['week', 'Switch off weekly summaries?', 'Weekly summaries are off'],
  ['away', 'Switch off emails after a break?', 'Emails after a break are off'],
])('the link for “%s” switches off one kind, and then the others', async (kind, question, answer) => {
  const { switchEmailOff } = await open(kind);
  await waitForTitle(question);
  // Some mail programs open every link.
  expect(switchEmailOff).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Keep them' })).toBeInTheDocument();

  await press('Switch them off');
  await waitForTitle(answer);
  expect(switchEmailOff).toHaveBeenCalledExactlyOnceWith('k-3_y', kind);

  await press('Switch off all reminders');
  await waitForTitle('All reminders are off');
  expect(switchEmailOff).toHaveBeenLastCalledWith('k-3_y', 'all');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to Learn' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Choose your emails' })).toBeInTheDocument();
});

test('without a connection, it says so and can be tried again', async () => {
  const { switchEmailOff } = await open('all', () => Promise.reject(new Error()));
  await press('Switch them off');
  expect(await screen.findByRole('alert')).toHaveTextContent(/connection/);
  expect(screen.getByRole('heading', { name: 'Switch off all reminders?' })).toBeInTheDocument();
  switchEmailOff.mockResolvedValue();
  await press('Switch them off');
  expect(await screen.findByRole('heading', { name: 'All reminders are off' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('while it’s on its way, nobody can choose to keep them', async () => {
  let finish = () => {};
  await open('streak', () => new Promise((done) => (finish = done)));
  await press('Switch them off');
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Keep them' })).toBeDisabled();
  finish();
  await waitForTitle('Streak reminders are off');
});

test('the link of someone else starts again', async () => {
  const { switchEmailOff, go } = await open('streak');
  await press('Switch them off');
  await waitForTitle('Streak reminders are off');
  await go('/emails/off/another/streak');
  await waitForTitle('Switch off streak reminders?');
  await press('Switch them off');
  expect(switchEmailOff).toHaveBeenLastCalledWith('another', 'streak');
});

test.each(['something', 'constructor'])('“%s” is no kind of email', async (kind) => {
  await open(kind);
  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
});
