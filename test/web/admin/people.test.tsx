import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { FoundPerson, People, PersonWithRole, RoleOutcome } from '@/api/admin';
import type { Account, AccountService } from '@/app/services';
import { ONA } from './lines';

const LINA = '01a2c310-fc40-7a0b-a501-315501960799';

const person = (change: Partial<PersonWithRole> = {}): PersonWithRole => ({
  learner: LINA,
  name: 'Lina',
  role: 'editor',
  addresses: ['lina@example.com'],
  since: '2026-12-28T10:00:00Z',
  givenBy: 'Ona',
  lastHereAt: null,
  ...change,
});
const ona = person({
  learner: ONA,
  name: 'Ona',
  role: 'admin',
  addresses: ['ona@example.com'],
  givenBy: null,
});

const newcomer: FoundPerson = {
  learner: LINA,
  addresses: ['lina@example.com'],
  learningSince: '2026-11-03T10:00:00Z',
  lastSeenAt: '2026-12-30T10:00:00Z',
  hasPasskey: true,
  hasTwoSteps: false,
  name: null,
  role: null,
};

const account = (hasJustSignedIn: boolean): Account => ({
  learner: ONA,
  waysToSignIn: [{ way: 'google', address: 'ona@example.com' }],
  offered: ['google', 'passkey'],
  hasJustSignedIn,
  hasTwoSteps: false,
  hasRole: true,
  isOfferDue: false,
  needsSecondStep: false,
});

type Options = {
  people?: PersonWithRole[];
  found?: FoundPerson[];
  hasJustSignedIn?: boolean;
  /** What giving or taking a role answers. */
  answer?: RoleOutcome | 403;
  account?: Partial<AccountService>;
  wide?: boolean;
};

async function open(options: Options = {}) {
  const {
    people = [ona],
    found = [newcomer],
    hasJustSignedIn = true,
    answer = 'done',
    wide = true,
  } = options;
  const asked: string[] = [];
  const server = { people, isDown: false };
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname.replace('/api/admin', '');
    if (request.method !== 'GET') asked.push(`${request.method} ${path} ${await request.text()}`.trim());
    if (server.isDown && request.method === 'GET') return new Response(null, { status: 503 });
    if (path === '/people/find') return Response.json(found);
    if (path.endsWith('/sign-out')) return new Response(null, { status: 204 });
    if (request.method !== 'GET')
      return answer === 403 ? new Response(null, { status: 403 }) : Response.json({ result: answer });
    if (path === '/me')
      return Response.json({
        learner: ONA,
        name: 'Ona',
        role: 'admin',
        rights: ['check-lines', 'manage-people'],
      });
    const roles: People['roles'] = [
      { role: 'editor', rights: ['check-lines'] },
      { role: 'admin', rights: ['check-lines', 'manage-people'] },
    ];
    return Response.json({ people: server.people, roles });
  });
  const { service } = fakeAccount(account(hasJustSignedIn), options.account);
  await renderAt('/admin/people', { wide, progress: { learner: ONA }, account: service });
  await screen.findByRole('heading', { name: 'Editors and admins' });
  return { asked, server };
}

const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));

async function find(address = 'lina@example.com') {
  await userEvent.type(screen.getByRole('textbox', { name: 'Their whole email address' }), address);
  await press('Find them');
}

// Dates in another year are written with it.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T12:00:00Z') }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

test('an admin finds someone, names them, and makes them an editor', async () => {
  const { asked, server } = await open();
  await find();
  const card = await screen.findByRole('region', { name: 'lina@example.com' });
  expect(card).toHaveTextContent('Learning since 3 November, last here 30 December');
  expect(card).toHaveTextContent('Has a passkey.');
  const button = within(card).getByRole('button', { name: 'Make an editor' });
  expect(button).toBeDisabled();
  await userEvent.type(within(card).getByRole('textbox', { name: 'Name that the others see' }), ' Lina ');
  server.people = [ona, person()];
  await userEvent.click(button);
  expect(await screen.findByText(/^Lina is an editor now/)).toBeInTheDocument();
  expect(card).not.toBeInTheDocument();
  expect(asked).toEqual([
    'POST /people/find {"address":"lina@example.com"}',
    `PUT /people/${LINA} {"name":"Lina","role":"editor"}`,
  ]);
  expect(screen.getByRole('row', { name: /^Lina/ })).toHaveTextContent('Editor28 December, by OnaNot yet');
  expect(screen.getByRole('row', { name: /^Ona/ })).toHaveTextContent('You');
});

test('the role says what it does where it is chosen', async () => {
  const { asked } = await open({ people: [ona, person()] });
  const editor = 'An editor checks lines, changes the course and sees the insights.';
  const admin = 'An admin does everything, also recordings, releases and people.';
  const choose = async (place: HTMLElement) => {
    const role = within(place).getByRole('combobox', { name: 'Role' });
    expect(role).toHaveAccessibleDescription(editor);
    await userEvent.selectOptions(role, 'Admin');
    expect(role).toHaveAccessibleDescription(admin);
  };
  await find();
  const card = await screen.findByRole('region', { name: 'lina@example.com' });
  await choose(card);
  await userEvent.type(within(card).getByRole('textbox', { name: 'Name that the others see' }), 'Lina');
  await userEvent.click(within(card).getByRole('button', { name: 'Make an admin' }));
  expect(await screen.findByText(/^Lina is an admin now/)).toBeInTheDocument();
  expect(asked.at(-1)).toBe(`PUT /people/${LINA} {"name":"Lina","role":"admin"}`);

  await press('Change Lina');
  await choose(await screen.findByRole('dialog', { name: 'Lina' }));
});

test.each([
  ['nobody', [], 'Nobody has an account with this address.'],
  [
    'someone without a key',
    [{ ...newcomer, hasPasskey: false }],
    'They have neither a passkey nor an authenticator app.',
  ],
  ['an editor', [{ ...newcomer, name: 'Lina', role: 'editor' as const }], 'Lina is an editor already.'],
])('finding %s gives no button', async (_, found, words) => {
  await open({ found });
  await find();
  expect(await screen.findByText((text) => text.startsWith(words))).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Make an editor' })).not.toBeInTheDocument();
});

test('someone gets another role in the list', async () => {
  const { asked } = await open({ people: [ona, person()] });
  await press('Change Lina');
  const dialog = await screen.findByRole('dialog', { name: 'Lina' });
  expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled();
  await userEvent.selectOptions(within(dialog).getByRole('combobox', { name: 'Role' }), 'Admin');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(asked).toEqual([`PUT /people/${LINA} {"name":"Lina","role":"admin"}`]);
  expect(screen.getByRole('button', { name: 'Change Lina' })).toHaveFocus();
});

test('taking a role away asks again, and keeping it is the easy answer', async () => {
  const { asked, server } = await open({ people: [ona, person()] });
  await press('Change Lina');
  await press('Take the role away');
  const dialog = screen.getByRole('dialog', { name: 'Take Lina’s role away?' });
  expect(within(dialog).getAllByRole('button').at(-1)).toHaveTextContent('Keep it');
  server.people = [ona];
  await press('Take it away');
  expect(await screen.findByText('Lina has no role any more.')).toBeInTheDocument();
  expect(asked).toEqual([`DELETE /people/${LINA}`]);
  expect(screen.queryByRole('row', { name: /^Lina/ })).not.toBeInTheDocument();
});

test('someone who lost their phone is signed out everywhere', async () => {
  const { asked } = await open({ people: [ona, person()], wide: false });
  await press('Change Lina');
  await press('Sign them out everywhere');
  expect(await screen.findByText('Lina is signed out everywhere.')).toBeInTheDocument();
  expect(asked).toEqual([`POST /people/${LINA}/sign-out`]);
});

test('after more than ten minutes it asks for the passkey first, and comes back here', async () => {
  await open({ hasJustSignedIn: false });
  await find();
  const dialog = await screen.findByRole('dialog', { name: 'Is it you?' });
  expect(within(dialog).getByRole('button', { name: /passkey/i })).toBeInTheDocument();
  expect(within(dialog).queryByRole('button', { name: /google/i })).not.toBeInTheDocument();
  expect(sessionStorage.getItem('gandrius-panel-place')).toContain('/admin/people');
});

test.each([
  [403 as const, 'dialog', 'Is it you?'],
  ['no-key' as const, 'alert', 'They need a passkey'],
])('when the server answers %s, the page says why', async (answer, role, words) => {
  await open({ people: [ona, person()], answer });
  await press('Change Lina');
  await userEvent.type(screen.getByRole('textbox', { name: 'Name that the others see' }), 'ute');
  await press('Save');
  await waitFor(() => expect(screen.getByRole(role)).toHaveTextContent(words));
});

test('looking for someone else takes the one before away at once', async () => {
  await open();
  await find();
  const card = await screen.findByRole('region', { name: 'lina@example.com' });
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  await press('Find them');
  expect(card).not.toBeInTheDocument();
});

test('when the list doesn’t come back after a change, it doesn’t show the old one', async () => {
  const { server } = await open({ people: [ona, person()] });
  await press('Change Lina');
  await press('Take the role away');
  server.isDown = true;
  await press('Take it away');
  await press('Try again');
  expect(screen.queryByRole('row', { name: /^Lina/ })).not.toBeInTheDocument();
  Object.assign(server, { isDown: false, people: [ona] });
  await press('Try again');
  expect(await screen.findByText('Lina has no role any more.')).toBeInTheDocument();
});

test('a slow answer about the sign-in doesn’t open a closed dialog again', async () => {
  let answer = (_: Account) => {};
  const read = vi.fn(async () => account(false));
  await open({ people: [ona, person()], account: { read } });
  read.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  await press('Change Lina');
  await press('Close');
  await act(async () => answer(account(false)));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
