import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { AdminLine, NewCheck, RecordingOrder, SavedCheck } from '@/api/admin';
import { line, ONA, saved, silent, talk, topics, withNew } from './lines';

/* A talk in Check: its text once, and the sound of each of its lines. */

const FIRST = 'Ko norėtumėte?';

type Options = {
  lines?: AdminLine[];
  /** What the server has once something was sent. */
  linesAfter?: AdminLine[];
  checks?: SavedCheck[];
  wide?: boolean;
};

async function open(
  path: string,
  { lines = [talk], linesAfter = lines, checks = [], wide = true }: Options = {},
) {
  const sent: NewCheck[] = [];
  const orders: RecordingOrder[] = [];
  const chosen: object[] = [];
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname, search } = new URL(request.url);
    if (pathname === '/api/admin/checks' && request.method === 'POST') {
      sent.push(...(await request.json()).checks);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'POST') {
      const order: RecordingOrder = await request.json();
      orders.push(order);
      const recording = {
        text: order.text,
        hash: `new-${orders.length}`,
        voice: order.voice,
        way: order.way,
      };
      return Response.json({ recording, problem: null, credits: order.credits });
    }
    if (request.method === 'PUT') {
      chosen.push(await request.json());
      return new Response(null, { status: 204 });
    }
    if (pathname === '/api/admin/recordings') asked.push(search);
    const answers: Record<string, unknown> = {
      '/api/admin/me': {
        ...{ learner: ONA, name: 'Ona', role: 'admin' },
        rights: ['check-lines', 'make-recordings'],
      },
      '/api/admin/lines': { topics, lines: sent.length || chosen.length ? linesAfter : lines },
      '/api/admin/checks': checks,
      '/api/admin/recordings': [],
      '/api/admin/recordings/credits': { canMake: true, used: [] },
    };
    return Response.json(answers[pathname]);
  });
  const page = await renderAt(path, { wide, account: fakeAccount(null).service });
  return { ...page, sent, orders, chosen, asked };
}

const heading = (name: string) => screen.findByRole('heading', { name });
/** Some are off until the server has said whether recordings can be made. */
async function press(name: string | RegExp) {
  await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
  await userEvent.click(screen.getByRole('button', { name }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

test('first all of its text, and then only the sound of each line that has one', async () => {
  const { sent, sound } = await open('/admin/check');
  expect(await heading('At the café')).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'The talk' })).getAllByRole('listitem')).toHaveLength(4);
  expect(screen.getByRole('region', { name: 'What does Ona want?' })).toHaveTextContent(
    'Tea without milk, right',
  );
  expect(screen.queryByText('This line has no sound yet.')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sound is wrong' })).not.toBeInTheDocument();
  await press('The text is right');

  // The first line has no sound, so there's nothing to say about it.
  expect(await heading('Norėčiau arbatos.')).toBeInTheDocument();
  expect(screen.getByText(/^Line of a talk in/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Text is wrong' })).not.toBeInTheDocument();
  await waitFor(() => expect(sound.playFile).toHaveBeenLastCalledWith('talk-2'));
  await press('The sound is right');
  expect(await heading('Su pienu ar be pieno?')).toBeInTheDocument();
  await press('Sound is wrong');

  await waitFor(() => expect(sent).toHaveLength(3));
  expect(sent).toMatchObject([
    { lineId: 'kavineje', subject: 'text', hash: 'text-kavineje', isRight: true },
    { lineId: 'kavineje', subject: 'sound', hash: 'talk-2', isRight: true },
    { lineId: 'kavineje', subject: 'sound', hash: 'talk-3', isRight: false },
  ]);
  expect(screen.getByText('4 of 5')).toBeInTheDocument();
});

test('a new one that sounds right is chosen for talks in that voice', async () => {
  const { sent } = await open('/admin/check/list?show=silent');
  const row = await screen.findByRole('row', { name: /^None Ko norėtumėte/ });
  expect(screen.getByText('One line')).toBeInTheDocument();
  expect(row).toHaveTextContent('No sound yet');
  await press(/^Make one for each, 14 credits/);
  await waitFor(() => expect(row).toHaveTextContent('New sound to hear'));
  await userEvent.click(screen.getByRole('link', { name: 'Listen to these' }));
  expect(await screen.findByText(/^It’s new/)).toBeInTheDocument();
  await press('The sound is right');
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent).toMatchObject([
    { lineId: 'kavineje', subject: 'sound', hash: 'new-1', chosenFor: FIRST, inTalksBy: 'zilvinas' },
  ]);
});

test('its page only makes and chooses what the talk can use', async () => {
  const { orders, chosen, asked } = await open('/admin/check/sound/kavineje~1');
  expect(await heading(FIRST)).toBeInTheDocument();
  expect(asked).toEqual(['?text=Ko%20nor%C4%97tum%C4%97te%3F&inTalksBy=zilvinas']);
  expect(screen.getByText('Voice: Žilvinas')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rima' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  await press(/^Make a new one/);
  expect(orders).toMatchObject([{ text: FIRST, voice: 'zilvinas', way: 'alone' }]);
  await press('Use this one');
  await waitFor(() =>
    expect(chosen).toEqual([{ lineId: 'kavineje', text: FIRST, hash: 'new-1', inTalksBy: 'zilvinas' }]),
  );
});

test('when someone else has given the line to another person, its page starts again with that voice', async () => {
  const turns = talk.talk?.turns.map((turn) => ({ ...turn, voice: 'rima' as const })) ?? [];
  const linesAfter = [{ ...talk, talk: talk.talk && { ...talk.talk, turns } }];
  const { orders, asked } = await open('/admin/check/sound/kavineje~1', { linesAfter });
  await press(/^Make a new one/);
  await press('Use this one');
  expect(await screen.findByText('Voice: Rima')).toBeInTheDocument();
  await waitFor(() => expect(asked.at(-1)).toContain('inTalksBy=rima'));
  await press(/^Make a new one/);
  await waitFor(() => expect(orders.map(({ voice }) => voice)).toEqual(['zilvinas', 'rima']));
});

test('the talk itself has no page for a recording', async () => {
  await open('/admin/check/sound/kavineje');
  expect(await screen.findByRole('heading', { level: 1 })).not.toHaveTextContent('At the café');
});

test('the same words in the same voice are made only once', async () => {
  const same = { ...silent(talk), id: 'vel' };
  const { orders } = await open('/admin/check/list?show=silent', { lines: [talk, same] });
  await press(/^Make one for each, 14 credits/);
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Make one/ })).not.toBeInTheDocument());
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument());
  expect(orders).toHaveLength(1);
  expect(screen.getAllByText('New sound to hear')).toHaveLength(2);
});

test('the list calls a talk by its name, and says what each part of it still needs', async () => {
  const checks = [
    saved('1', 'kavineje', 'text'),
    saved('2', 'kavineje', 'sound', { hash: 'talk-2', isRight: false }),
  ];
  await open('/admin/check/list?show=all', { checks });
  const [, ...rows] = await screen.findAllByRole('row');
  expect(rows).toHaveLength(5);
  expect(rows[0]).toHaveTextContent(/^At the caféTalk.*Text is right/);
  expect(within(rows[0] as HTMLElement).queryByRole('link', { name: /recordings/ })).not.toBeInTheDocument();
  expect(rows[1]).toHaveTextContent('No sound yet');
  expect(screen.getByText('No sound yet')).toHaveClass('text-muted');
  expect(rows[2]).toHaveTextContent('Sound is wrong');
  expect(rows[3]).toHaveTextContent('Sound not checked');
});

test('another recording for the rest of the course can take away the one that a talk played', async () => {
  const tea = withNew(silent(line('tea', 'Norėčiau arbatos.', 'I’d like some tea.')));
  const turns = talk.talk?.turns.map((turn, at) => (at === 1 ? { ...turn, recording: null } : turn)) ?? [];
  const after = { ...talk, talk: talk.talk && { ...talk.talk, turns } };
  const { go } = await open('/admin/check', { lines: [tea, talk], linesAfter: [tea, after] });
  await press('Both are right');
  await go('/admin/check/list?show=all');
  await waitFor(() => expect(screen.getAllByText('No sound yet')).toHaveLength(2));
});
