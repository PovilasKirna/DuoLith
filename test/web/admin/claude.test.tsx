import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Key, Right } from '@/api/admin';
import type { Account } from '@/app/services';
import { ONA } from './lines';

const SECRET = 'gandrius_only-once';

const key = (change: Partial<Key> = {}): Key => ({
  id: '01a2c310-fc40-7a0b-a501-315501960701',
  name: 'My Claude',
  owner: 'Ona',
  madeAt: '2026-12-28T10:00:00Z',
  lastUsedAt: null,
  endsAt: '2027-03-28T10:00:00Z',
  ...change,
});

const account: Account = {
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  offered: ['google', 'passkey'],
  hasJustSignedIn: false,
  hasTwoSteps: false,
  hasRole: true,
  isOfferDue: false,
  needsSecondStep: false,
};

type Options = { keys?: Key[]; status?: number; rights?: Right[]; wide?: boolean; answers?: Promise<void> };

async function open({
  keys = [],
  status = 200,
  rights = ['use-claude'],
  wide = true,
  answers,
}: Options = {}) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname.replace('/api/admin', '');
    if (path === '/me') return Response.json({ learner: ONA, name: 'Ona', role: 'admin', rights });
    if (path === '/keys' && request.method === 'GET') return Response.json(keys);
    if (!path.startsWith('/keys')) return Response.json([]);
    asked.push(`${request.method} ${path} ${await request.text()}`.trim());
    await answers;
    if (status !== 200) return new Response(null, { status });
    if (request.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ secret: SECRET, key: key({ id: 'new', name: 'On my phone' }) });
  });
  await renderAt('/admin/claude', {
    wide,
    progress: { learner: ONA },
    account: fakeAccount(account).service,
  });
  await screen.findByRole('heading', { name: 'Keys that work now' });
  return { asked };
}

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));

async function make(name = ' On my phone ') {
  await userEvent.type(screen.getByRole('textbox', { name: /^What to call it/ }), name);
  await press('Make a key');
}

// Dates in another year are written with it.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T12:00:00Z') }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

test('a new key is shown once, with where to put it', async () => {
  // It brings a clipboard, which this browser doesn't have.
  userEvent.setup();
  const { asked } = await open();
  expect(screen.getByText('There are none, so Claude can’t get in.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Make a key' })).toBeDisabled();
  await make();
  const card = await screen.findByRole('region', { name: 'Copy your new key now' });
  expect(card).toHaveTextContent(`${location.origin}/api/mcp`);
  expect(within(card).getByText(`Bearer ${SECRET}`)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Copy your new key now' })).toHaveFocus();
  await press('Copy the value');
  expect(await navigator.clipboard.readText()).toBe(`Bearer ${SECRET}`);
  expect(asked).toEqual([`POST /keys {"by":"${ONA}","name":"On my phone"}`]);

  await press('I have it');
  expect(screen.getByRole('heading', { name: 'Make a key' })).toHaveFocus();
  expect(document.body).not.toHaveTextContent(SECRET);
  expect(screen.getByRole('row', { name: /^On my phone/ })).toHaveTextContent(
    'Ona, 28 DecemberNot yet28 March 2027',
  );
});

test('after more than ten minutes it asks for the passkey first, and comes back here', async () => {
  await open({ status: 403 });
  await make();
  const dialog = await screen.findByRole('dialog', { name: 'Is it you?' });
  expect(await within(dialog).findByRole('button', { name: /passkey/i })).toBeInTheDocument();
  expect(sessionStorage.getItem('gandrius-panel-place')).toContain('/admin/claude');
});

test('when another tab has signed in someone else, the panel closes', async () => {
  await open({ status: 409 });
  await make();
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Make a key' })).not.toBeInTheDocument());
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('whoever is only an editor by now isn’t asked to sign in again', async () => {
  const rights: Right[] = ['use-claude'];
  await open({ status: 403, rights });
  rights.pop();
  await make();
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Make a key' })).not.toBeInTheDocument());
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('when making one fails, the name is still there', async () => {
  await open({ status: 503 });
  await make('My Claude');
  expect(await screen.findByRole('alert')).toHaveTextContent('That didn’t work. Try again.');
  expect(screen.getByRole('textbox', { name: /^What to call it/ })).toHaveValue('My Claude');
});

test('ending a key asks again, and keeping it is the easy answer', async () => {
  const { asked } = await open({ keys: [key()], wide: false });
  expect(screen.getByRole('row', { name: /^My Claude/ })).toHaveTextContent(
    'Made by Ona, 28 December. Not used yet. Ends 28 March 2027.',
  );
  await press('End My Claude');
  const dialog = await screen.findByRole('dialog', { name: 'End “My Claude”?' });
  expect(within(dialog).getAllByRole('button').at(-1)).toHaveTextContent('Keep it');
  await press('End it');
  expect(await screen.findByText('“My Claude” has ended.')).toBeInTheDocument();
  expect(asked).toEqual([`DELETE /keys/${key().id}`]);
  expect(screen.queryByRole('row', { name: /^My Claude/ })).not.toBeInTheDocument();
});

test('when ending one fails, the dialog says so', async () => {
  await open({ keys: [key()], status: 503 });
  await press('End My Claude');
  await press('End it');
  const dialog = screen.getByRole('dialog', { name: 'End “My Claude”?' });
  await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('That didn’t work.'));
  expect(screen.getAllByRole('alert')).toHaveLength(1);
});

test('a key that ends late doesn’t close the question about another one', async () => {
  let answer = () => {};
  const late = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const keys = [key(), key({ id: 'other', name: 'On my phone' })];
  await open({ keys, answers: late });
  await press('End My Claude');
  await press('End it');
  await userEvent.keyboard('{Escape}');
  await press('End On my phone');
  answer();

  expect(await screen.findByText('“My Claude” has ended.')).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'End “On my phone”?' })).toBeInTheDocument();
});
