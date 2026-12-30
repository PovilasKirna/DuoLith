import { beforeEach, expect, test, vi } from 'vitest';
import { createCheckbook } from '@/admin/checkbook';
import { createWaitingRoom } from '@/admin/waiting';
import { PanelClosed, type SavedCheck } from '@/api/admin';
import { line, ONA, saved, silent } from './lines';

const cat = line('w1', 'katė', 'cat');
const dog = line('w2', 'šuo', 'dog');
const catDrill = line('d1', 'katė', 'cat (ending)', 'gimtadienis', 'w1');

const right = { text: { isRight: true }, sound: { isRight: true } };

function open(from: SavedCheck[] = [], send = vi.fn(async (..._: unknown[]) => {})) {
  const onClosed = vi.fn();
  const room = createWaitingRoom(localStorage, ONA);
  const book = createCheckbook({ me: { learner: ONA, name: 'Ona' }, saved: from, room, send, onClosed });
  return { book, room, send, onClosed, state: (one = cat) => book.getSnapshot().stateOf(one) };
}

beforeEach(() => localStorage.clear());

test('a line is left until both its text and its sound are right', () => {
  const { book, state } = open([saved('1', 'w1', 'text')]);
  expect(state()).toMatchObject({ isLeft: true, isWrong: false, text: { by: 'Jonas' } });
  book.check(cat, { sound: { isRight: true } });
  expect(state()).toMatchObject({ isLeft: false, sound: { by: 'Ona', isMine: true } });
});

test('a wrong one isn’t left, because it has to be corrected first', () => {
  const { book, state } = open();
  book.check(cat, { sound: { isRight: false } });
  expect(state()).toMatchObject({ isLeft: false, isWrong: true });
});

test('a line without a recording only needs its text', () => {
  const { book, state } = open();
  book.check(silent(cat), right);
  expect(state(silent(cat)).isLeft).toBe(false);
  expect(state(cat).isLeft).toBe(true);
});

test('a text or a recording that has changed has to be checked again', () => {
  const { state } = open([saved('1', 'w1', 'text'), saved('2', 'w1', 'sound', { hash: 'an-older-one' })]);
  expect(state()).toMatchObject({ isLeft: true, sound: undefined });
  expect(state({ ...cat, textHash: 'corrected' }).text).toBeUndefined();
});

test('two lines with one recording share what was said about the sound, not about the text', () => {
  const { book, state } = open();
  book.check(cat, right);
  expect(state(catDrill).sound?.isRight).toBe(true);
  expect(state(catDrill).text).toBeUndefined();
});

test('the newest counts, and taking it back brings back the one before', async () => {
  const { book, state, send } = open([saved('1', 'w1', 'sound')]);
  const ids = book.check(cat, { sound: { isRight: false, note: 'too fast' } });
  expect(state().sound).toMatchObject({ isRight: false, note: 'too fast' });
  book.takeBack(ids);
  expect(state().sound).toMatchObject({ id: '1', isRight: true });
  await vi.waitFor(() => expect(send).toHaveBeenLastCalledWith(ONA, [], ids));
});

test('it goes on after the last line of this person, not of someone else', () => {
  const { book } = open([saved('2', 'w2', 'text'), saved('1', 'w1', 'text', { isMine: true })]);
  expect(book.getSnapshot().lastLineId).toBe('w1');
  const ids = book.check(dog, right);
  expect(book.getSnapshot().lastLineId).toBe('w2');
  book.takeBack(ids);
  expect(book.getSnapshot().lastLineId).toBe('w1');
});

test('one that waited for a connection doesn’t count over a later one', () => {
  const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  open([], offline).book.check(cat, { sound: { isRight: false } });
  const { state } = open([saved('2', 'w1', 'sound', { at: '2100-01-01T00:00:00Z' })], offline);
  expect(state().sound).toMatchObject({ id: '2', isRight: true });
});

test('without a connection everything waits, also after a reload, and is then sent once', async () => {
  const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  const before = open([], offline);
  const [text = '', sound = ''] = before.book.check(cat, right);
  await vi.waitFor(() => expect(before.book.getSnapshot().waiting).toBe(2));

  const { book, send, room, state } = open();
  expect(state().isLeft).toBe(false);
  await book.send();

  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0]?.[1]).toMatchObject([{ id: text }, { id: sound }]);
  expect(room.list().size).toBe(0);
  await book.send();
  expect(send).toHaveBeenCalledOnce();
});

test('at most fifty go at once', async () => {
  const offline = open([], vi.fn().mockRejectedValue(new Error()));
  for (let i = 0; i < 30; i++) offline.book.check(cat, right);
  const { book, send } = open();
  await book.send();
  expect(send.mock.calls.map(([, checks]) => (checks as unknown[]).length)).toEqual([50, 10]);
});

test('when the panel has closed, it says so and keeps the check', async () => {
  const { book, onClosed, room } = open([], vi.fn().mockRejectedValue(new PanelClosed('sign-in')));
  book.check(cat, { text: { isRight: true } });
  await vi.waitFor(() => expect(onClosed).toHaveBeenCalledWith('sign-in'));
  expect(room.list().size).toBe(1);
});
