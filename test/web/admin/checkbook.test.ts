import { beforeEach, expect, test, vi } from 'vitest';
import { createCheckbook } from '@/admin/checkbook';
import type { Entry } from '@/admin/entries';
import { createWaitingRoom } from '@/admin/waiting';
import { PanelClosed, type SavedCheck } from '@/api/admin';
import { line, ONA, saved, silent, withNew } from './lines';

const cat = line('w1', 'katė', 'cat');
const dog = line('w2', 'šuo', 'dog');
const catDrill = line('d1', 'katė', 'cat (ending)', 'gimtadienis', 'w1');

const right = { text: { isRight: true }, sound: { isRight: true } };

function open(from: SavedCheck[] = [], send = vi.fn(async (..._: unknown[]) => {}), now = from) {
  const onClosed = vi.fn();
  const read = vi.fn(async () => now);
  const room = createWaitingRoom(localStorage, ONA);
  const book = createCheckbook({
    me: { learner: ONA, name: 'Ona' },
    saved: from,
    room,
    send,
    read,
    onClosed,
  });
  return { book, room, send, read, onClosed, state: (one = cat) => book.getSnapshot().stateOf(one) };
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

test('a clock that is behind doesn’t bring back what someone has said since', () => {
  const { book, state } = open([saved('2', 'w1', 'sound', { at: '2100-01-01T00:00:00Z' })]);
  book.check(cat, { sound: { isRight: false } });
  expect(state().sound).toMatchObject({ id: '2', isRight: true });
});

test('taking something back after a reload shows what the server had before it', async () => {
  const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  // The server only gives the newest of each person, so the one before it isn't here.
  const newest = saved('2', 'w1', 'sound', { isRight: false, isMine: true });
  open([newest], offline).book.takeBack(['2']);
  const { book, state, read } = open([newest], undefined, [saved('1', 'w1', 'sound')]);
  expect(state().sound).toBeUndefined();
  await book.send();
  expect(read).toHaveBeenCalledOnce();
  expect(state().sound).toMatchObject({ id: '1', isRight: true });
});

test('what another tab has left waiting is sent, and counts here too', async () => {
  const offline = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  const theirs = saved('9', 'w2', 'text', { isMine: true });
  const { book, state, read } = open([], undefined, [theirs]);
  open([], offline).book.check(dog, { text: { isRight: true } });
  book.check(cat, right);
  await vi.waitFor(() => expect(state(dog).text).toMatchObject({ id: '9' }));
  expect(state()).toMatchObject({ isLeft: false });
  // Its own ones don't need that.
  book.check(dog, right);
  await book.send();
  expect(read).toHaveBeenCalledOnce();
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

test('a new recording is listened to when learners have none, or a wrong one', () => {
  const { book } = open([saved('1', 'w2', 'sound', { isRight: false })]);
  const heard = (one: Entry) => book.getSnapshot().heardIn(one)?.hash;
  expect(heard(silent(cat))).toBeUndefined();
  expect(heard(withNew(silent(cat)))).toBe('new-w1');
  expect(heard(withNew(cat))).toBe('sound-w1');
  expect(heard(withNew(dog))).toBe('new-w2');
});

test('a line with the right text comes back for its new recording, and is done once it was chosen', () => {
  const { book, room, state } = open(
    [saved('1', 'w1', 'text')],
    vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
  );
  const fresh = withNew(silent(cat));
  expect(state(silent(cat)).isLeft).toBe(false);
  expect(state(fresh)).toMatchObject({ isLeft: true, sound: undefined });

  book.check(fresh, right);

  expect(state(fresh)).toMatchObject({ isLeft: false, sound: { isRight: true } });
  expect([...room.list().values()]).toMatchObject([
    { check: { subject: 'text', hash: 'text-w1' } },
    { check: { subject: 'sound', hash: 'new-w1', chosenFor: 'katė' } },
  ]);
});

test('a new recording that sounds wrong isn’t chosen, and neither is one that learners hear already', () => {
  const { book, room, state } = open([], vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const fresh = withNew(silent(cat));
  book.check(fresh, { sound: { isRight: false } });
  book.check(dog, right);
  expect(state(fresh)).toMatchObject({ isLeft: false, isWrong: true });
  expect(JSON.stringify([...room.list().values()])).not.toContain('chosenFor');
});

test('one that was right before but isn’t what learners hear still has to be chosen', () => {
  const { state } = open([
    saved('1', 'w1', 'text'),
    saved('2', 'w1', 'sound', { isRight: false }),
    saved('3', 'w1', 'sound', { hash: 'new-w1' }),
  ]);
  expect(state(withNew(cat))).toMatchObject({ isLeft: true, isWrong: false, sound: undefined });
});

test('asked to read again, it does so after sending, and once more for what was said in between', async () => {
  const { book, send, read } = open();
  read.mockImplementationOnce(async () => {
    book.check(dog, right);
    return [];
  });
  book.check(cat, right);
  book.readAgain();
  expect(read).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.invocationCallOrder[1]).toBeLessThan(read.mock.invocationCallOrder[1] ?? 0);
});
