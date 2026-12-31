import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { AdminLine, NewCheck, SavedCheck } from '@/api/admin';
import type { Sound } from '@/app/services';
import { line, noChanges, ONA, saved, silent, topics, withNew } from './lines';

const LETTER = line('a', 'Ačiū', 'Thank you', 'raides');
const PRESENT = line('b', 'Tai yra dovana.', 'This is a present.');
const QUESTION = silent(line('c', 'Kada tavo gimtadienis?', 'When is your birthday?'));
const RAIN = line('d', 'Lyja.', 'It’s raining.', 'orai');

type Sent = { by: string; checks: NewCheck[]; takenBack: string[] };
type Options = {
  me?: number;
  lines?: AdminLine[];
  checks?: SavedCheck[];
  /** What saving answers. Zero is no connection. */
  saving?: number;
  sound?: Partial<Sound>;
  wide?: boolean;
  rights?: string[];
  onSaved?: () => void;
};

/** The panel at an address, with a server that answers from here. */
async function open(path: string, options: Options = {}) {
  const { me = 200, lines = [LETTER, PRESENT, QUESTION, RAIN], checks = [], sound, wide } = options;
  const { rights = ['check-lines'] } = options;
  const sent: Sent[] = [];
  const server = { me, saving: options.saving ?? 204 };
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (request.method === 'POST') {
      if (!server.saving) throw new TypeError('Failed to fetch');
      if (server.saving === 204) {
        sent.push(await request.json());
        options.onSaved?.();
      }
      return new Response(null, { status: server.saving });
    }
    if (pathname === '/api/admin/lines') return Response.json({ topics, lines });
    if (pathname === '/api/admin/checks') return Response.json(checks);
    if (pathname === '/api/admin/changes') return Response.json(noChanges);
    if (pathname !== '/api/admin/me') return new Response(null, { status: 404 });
    if (!server.me) throw new TypeError('Failed to fetch');
    const body = { learner: ONA, name: 'Ona', role: 'editor', rights };
    return Response.json(body, { status: server.me });
  });
  const { service } = fakeAccount(null);
  const page = await renderAt(path, { sound, wide, account: service });
  return { ...page, sent, server, service };
}

const heading = (name: string | RegExp) => screen.findByRole('heading', { name });
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const checksIn = (sent: Sent[]) => sent.flatMap(({ checks }) => checks);

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

test.each([
  [404, 'Page not found'],
  [403, 'Is it you?'],
])('the server answers %s, so the page says “%s”', async (me, title) => {
  await open('/admin', { me });
  expect(await heading(title)).toBeInTheDocument();
});

test('without a connection, it can be tried again', async () => {
  const { server } = await open('/admin/check', { me: 0 });
  const retry = await screen.findByRole('button', { name: 'Try again' });
  server.me = 200;
  await userEvent.click(retry);
  expect(await heading('Ačiū')).toBeInTheDocument();
});

test('a line plays by itself, and “Both are right” saves two checks and goes on', async () => {
  const { sound, sent } = await open('/admin/check');
  expect(await heading('Ačiū')).toHaveFocus();
  expect(sound.playFile).toHaveBeenCalledWith('sound-a');
  expect(screen.getByText('0 of 4')).toBeInTheDocument();

  await press('Both are right');

  expect(await heading('Tai yra dovana.')).toHaveFocus();
  expect(screen.getByText('1 of 4')).toBeInTheDocument();
  await waitFor(() => expect(checksIn(sent)).toHaveLength(2));
  expect(sent[0]?.by).toBe(ONA);
  expect(checksIn(sent)).toMatchObject([
    { lineId: 'a', subject: 'text', hash: 'text-a', isRight: true },
    { lineId: 'a', subject: 'sound', hash: 'sound-a', isRight: true },
  ]);
});

test('nobody can say that it sounds right before they’ve heard it', async () => {
  const playFile = vi.fn().mockResolvedValue(false);
  const { sent } = await open('/admin/check', { sound: { playFile } });
  await heading('Ačiū');
  await press('Both are right');
  expect(await screen.findByRole('alert')).toHaveTextContent('The sound didn’t load.');
  expect(await heading('Ačiū')).toBeInTheDocument();

  playFile.mockResolvedValue(true);
  await press('Both are right');
  expect(sent).toEqual([]);
  await press('Both are right');
  expect(await heading('Tai yra dovana.')).toBeInTheDocument();
});

test('two quick presses don’t count as heard when neither of them plays', async () => {
  // The first one is cut off by the second, which isn't a failure to the player.
  const answers = [false, true, false];
  const playFile = vi.fn(async () => answers.shift() ?? false);
  await open('/admin/check', { sound: { playFile } });
  await heading('Ačiū');
  const speaker = screen.getByRole('button', { name: /^Listen to/ });
  fireEvent.click(speaker);
  fireEvent.click(speaker);
  await screen.findByRole('alert');
  await press('Both are right');
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(await heading('Ačiū')).toBeInTheDocument();
});

test('signing in again leads back to the same lines', async () => {
  const { path, go, server } = await open('/admin/check/list?topic=orai&show=all', { me: 403 });
  await heading('Is it you?');
  server.me = 200;
  await go('/sign-in?from=admin');
  await go('/admin');
  expect(await heading('Lines')).toBeInTheDocument();
  expect(path()).toBe('/admin/check/list');
  expect(await screen.findByText('One line')).toBeInTheDocument();

  await go('/');
  await go('/admin');
  expect(await heading('Admin')).toBeInTheDocument();
});

test('a wrong one gets a note, and can be undone', async () => {
  const { sent } = await open('/admin/check');
  await press('Sound is wrong');
  expect(await heading('Tai yra dovana.')).toBeInTheDocument();
  expect(screen.getByText('Sound is wrong', { selector: 'p span' })).toBeInTheDocument();

  await press('Add a note');
  await userEvent.type(screen.getByLabelText('Note'), 'too fast{Enter}');
  await waitFor(() => expect(checksIn(sent)).toHaveLength(2));
  const [first, second] = checksIn(sent);
  expect(second).toMatchObject({ lineId: 'a', subject: 'sound', isRight: false, note: 'too fast' });
  await waitFor(() => expect(sent.flatMap(({ takenBack }) => takenBack)).toEqual([first?.id]));

  await press('Undo');
  expect(await heading('Ačiū')).toBeInTheDocument();
  await waitFor(() => expect(sent.flatMap(({ takenBack }) => takenBack)).toEqual([first?.id, second?.id]));
  expect(screen.getByText('0 of 4')).toBeInTheDocument();
});

test('keys do everything on a computer, and don’t press twice', async () => {
  const { sound, sent } = await open('/admin/check', { wide: true });
  await heading('Ačiū');
  // Only once it plays does the page listen to keys.
  await waitFor(() => expect(sound.playFile).toHaveBeenCalledTimes(1));
  fireEvent.keyDown(document.activeElement ?? document.body, { key: ' ' });
  expect(sound.playFile).toHaveBeenCalledTimes(2);
  await userEvent.keyboard('t');
  await heading('Tai yra dovana.');
  fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
  await userEvent.keyboard('k');
  await heading('Kada tavo gimtadienis?');
  await userEvent.keyboard('{ArrowLeft}');
  await heading('Tai yra dovana.');
  await waitFor(() => expect(checksIn(sent)).toHaveLength(1));
  expect(checksIn(sent)).toMatchObject([{ lineId: 'a', subject: 'text', isRight: false }]);

  // Enter on a button is that button, and not the line as well.
  screen.getByRole('button', { name: 'Skip' }).focus();
  await userEvent.keyboard('{Enter}');
  await heading('Kada tavo gimtadienis?');
  expect(checksIn(sent)).toHaveLength(1);
});

test('a line without a recording only asks about the text', async () => {
  const { sound, sent } = await open('/admin/check?show=silent');
  await heading('Kada tavo gimtadienis?');
  expect(sound.playFile).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Sound is wrong' })).not.toBeInTheDocument();
  await press('The text is right');
  await heading('That’s all of them');
  await waitFor(() => expect(checksIn(sent)).toMatchObject([{ lineId: 'c', subject: 'text' }]));
});

test('new voices are heard and chosen together with the text', async () => {
  const lines = [withNew(silent(LETTER)), withNew(PRESENT), withNew(QUESTION)];
  const checks = [
    saved('1', 'a', 'text'),
    saved('2', 'b', 'text'),
    saved('3', 'b', 'sound', { isRight: false, note: 'too fast' }),
  ];
  const rights = ['check-lines', 'make-recordings'];
  const { sound, sent } = await open('/admin/check', { lines, checks, rights });
  expect(await heading('Ačiū')).toBeInTheDocument();
  expect(sound.playFile).toHaveBeenLastCalledWith('new-a');
  expect(screen.getByText(/^It’s new/)).toBeInTheDocument();
  await press('Both are right');

  expect(await heading('Tai yra dovana.')).toBeInTheDocument();
  expect(sound.playFile).toHaveBeenLastCalledWith('new-b');
  expect(screen.getByText('The old one sounds wrong: too fast')).toBeInTheDocument();
  await press('Both are right');

  expect(await heading('Kada tavo gimtadienis?')).toBeInTheDocument();
  await press('Sound is wrong');
  expect(await heading('That’s all of them')).toBeInTheDocument();

  await waitFor(() => expect(checksIn(sent)).toHaveLength(5));
  const sounds = checksIn(sent).filter(({ subject }) => subject === 'sound');
  expect(sounds.map(({ hash, isRight, chosenFor }) => [hash, isRight, chosenFor])).toEqual([
    ['new-a', true, 'Ačiū'],
    ['new-b', true, 'Tai yra dovana.'],
    ['new-c', false, undefined],
  ]);
  await userEvent.click(screen.getByRole('link', { name: 'See the list' }));
  expect(await screen.findByRole('row', { name: /Ačiū/ })).toHaveTextContent('Both are right');
  expect(screen.getByRole('row', { name: /dovana/ })).toHaveTextContent('Both are right');
});

test('a voice that was approved without a connection stays approved after coming back', async () => {
  const lines = [withNew(QUESTION)];
  const checks: SavedCheck[] = [];
  const { server, sent, go } = await open('/admin/check', {
    ...{ lines, checks, saving: 0, rights: ['check-lines', 'make-recordings'] },
    // From then on, the server says so too.
    onSaved: () => {
      lines[0] = { ...QUESTION, recording: withNew(QUESTION).newest };
      checks.push(saved('1', 'c', 'text'), saved('2', 'c', 'sound', { hash: 'new-c' }));
    },
  });
  await heading('Kada tavo gimtadienis?');
  await press('Both are right');
  expect(await screen.findByText(/^No connection/)).toBeInTheDocument();

  await go('/');
  server.saving = 204;
  await go('/admin/check/list?show=all');

  await waitFor(() => expect(checksIn(sent)).toHaveLength(2));
  const row = await screen.findByRole('row', { name: /gimtadienis/ });
  await waitFor(() => expect(row).toHaveTextContent('Both are right'));
  expect(row).not.toHaveTextContent('1 new');
});

test('after waiting for a connection, it shows what someone else chose in the meantime', async () => {
  const lines = [withNew(QUESTION), RAIN];
  const { server } = await open('/admin/check', {
    ...{ lines, checks: [], saving: 0, rights: ['check-lines', 'make-recordings'] },
    onSaved: () => {
      lines[0] = { ...withNew(QUESTION), recording: withNew(QUESTION, 'theirs').newest };
    },
  });
  await heading('Kada tavo gimtadienis?');
  await press('Both are right');
  expect(await screen.findByText(/^No connection/)).toBeInTheDocument();
  server.saving = 204;
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(screen.queryByText(/^No connection/)).not.toBeInTheDocument());

  await userEvent.click(screen.getByRole('link', { name: 'All lines' }));
  expect(await screen.findByRole('row', { name: /gimtadienis/ })).toHaveTextContent('1 new');
});

test('who can’t choose recordings hears what learners hear', async () => {
  await open('/admin/check', { lines: [withNew(QUESTION)] });
  expect(await heading('Kada tavo gimtadienis?')).toBeInTheDocument();
  expect(screen.getByText('This line has no sound yet.')).toBeInTheDocument();
});

test('it goes on after the last line, and comes back to the skipped ones', async () => {
  const checks = [saved('1', 'b', 'text', { isMine: true }), saved('2', 'b', 'sound', { isMine: true })];
  await open('/admin/check', { checks });
  await heading('Kada tavo gimtadienis?');
  await press('Skip');
  await heading('Lyja.');
  await press('Both are right');
  await heading('Ačiū');
  await press('Both are right');
  await heading('That was the last one');
  expect(screen.getByText('You skipped one.')).toBeInTheDocument();
  await press('Check the skipped ones');
  await heading('Kada tavo gimtadienis?');
});

test('without a connection it says what waits, and signing in again keeps it', async () => {
  const { server, sent } = await open('/admin/check', { saving: 0 });
  await heading('Ačiū');
  await press('Both are right');
  expect(await screen.findByText(/2 answers are waiting/)).toBeInTheDocument();
  server.saving = 403;
  await press('Text is wrong');
  expect(await heading('Is it you?')).toBeInTheDocument();
  expect(sent).toEqual([]);
  expect(Object.keys(localStorage).filter((name) => name.startsWith('gandrius-check-'))).toHaveLength(3);
});

test('the list finds lines, says what was said, and leads to listening', async () => {
  const checks = [saved('1', 'b', 'sound', { isRight: false, note: 'too fast' })];
  const { sound, path } = await open('/admin/check/list?show=all', { checks });
  await heading('Lines');
  const row = screen.getByRole('row', { name: /dovana/ });
  expect(row).toHaveTextContent('Sound is wrong: too fast');
  expect(row).toHaveTextContent('Jonas');
  await userEvent.click(within(row).getByRole('button'));
  expect(sound.playFile).toHaveBeenCalledWith('sound-b');

  await userEvent.type(screen.getByLabelText('With the words'), 'gimt');
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
  await userEvent.clear(screen.getByLabelText('With the words'));
  await userEvent.selectOptions(screen.getByLabelText('Topic'), 'All of level 2 (1 left)');
  await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
  await userEvent.click(screen.getAllByRole('link', { name: 'Listen to these' })[0] as HTMLElement);
  expect(await heading('Lyja.')).toBeInTheDocument();
  expect(path()).toBe('/admin/check');
});

test('a long list comes in parts', async () => {
  const lines = Array.from({ length: 120 }, (_, i) => line(`w${i}`, `žodis ${i}`, `word ${i}`));
  await open('/admin/check/list', { lines });
  expect(await screen.findByText('120 lines')).toBeInTheDocument();
  expect(screen.getAllByRole('row')).toHaveLength(101);
  await press('Show more');
  expect(screen.getAllByRole('row')).toHaveLength(121);
});

test('a wrong text leads to where it can be corrected, for those who may', async () => {
  const rights = ['check-lines', 'edit-course'];
  const { go } = await open('/admin/check', { wide: true, rights });
  await heading('Ačiū');
  await press(/^Sound is wrong/);
  expect(screen.queryByRole('link', { name: 'Correct it' })).toBeNull();
  await press(/^Text is wrong/);
  const link = await screen.findByRole('link', { name: 'Correct it' });
  expect(link).toHaveAttribute('href', '/admin/course/line/b');
  await go('/admin/check/list?show=all');
  expect(await screen.findByRole('link', { name: 'Lyja.' })).toHaveAttribute('href', '/admin/course/line/d');
});

test('who only checks sees the text without a link', async () => {
  await open('/admin/check/list?show=all', { wide: true });
  expect(await screen.findByRole('table')).toHaveTextContent('Lyja.');
  expect(screen.queryByRole('link', { name: 'Lyja.' })).toBeNull();
});
