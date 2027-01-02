import { expect, test } from 'vitest';
import {
  type Entry,
  entriesOf,
  hasSilence,
  mayChangeTalks,
  withChosen,
  withNew,
  withoutNew,
} from '@/admin/entries';
import type { AdminLine, Recording } from '@/api/admin';
import { line, silent, talk } from './lines';

const TEA = 'Norėčiau arbatos.';
const tea = silent(line('t', TEA, 'I’d like some tea.'));
const said = (hash: string, change: Partial<Recording> = {}): Recording => ({
  ...{ text: TEA, hash, voice: 'rima', way: 'alone' },
  ...change,
});
/** What the second line of the talk has, which says the same as the ordinary line. */
const inTalk = (lines: AdminLine[]) => lines[1]?.talk?.turns[1];
const silentTalk = {
  ...talk,
  talk: talk.talk && {
    ...talk.talk,
    turns: talk.talk.turns.map((turn) => ({ ...turn, recording: null })),
  },
};
const course = [tea, silentTalk];
const [ordinary, ofTalk] = [entriesOf(tea)[0], entriesOf(talk)[2]] as [Entry, Entry];

test('a talk is one thing to read, and then each of its lines one to hear', () => {
  expect(entriesOf(tea)).toMatchObject([{ id: 't', lineId: 't', about: 'text and sound', inTalksBy: null }]);
  const entries = entriesOf(talk);
  expect(entries.map(({ id, about, inTalksBy }) => [id, about, inTalksBy])).toEqual([
    ['kavineje', 'text', null],
    ['kavineje~1', 'sound', 'zilvinas'],
    ['kavineje~2', 'sound', 'rima'],
    ['kavineje~3', 'sound', 'zilvinas'],
    ['kavineje~4', 'sound', 'rima'],
  ]);
  expect(entries[2]).toMatchObject({ lt: TEA, en: 'I’d like some tea.', lineId: 'kavineje' });
  expect(hasSilence(talk)).toBe(true);
});

test('a new recording is for everything with these words, but for a talk only in the right voice', () => {
  const byRima = withNew(course, ordinary, said('new'));
  expect(byRima[0]).toMatchObject({ newRecordings: 1, newest: { hash: 'new' } });
  expect(inTalk(byRima)).toMatchObject({ newRecordings: 1, newest: { hash: 'new' } });
  expect(byRima[1]?.talk?.turns[0]?.newRecordings).toBe(0);
  for (const other of [said('new', { voice: 'alice' }), said('new', { way: 'sentence' })]) {
    const lines = withNew(course, ordinary, other);
    expect(lines[0]?.newRecordings).toBe(1);
    expect(inTalk(lines)?.newRecordings).toBe(0);
  }
  expect(inTalk(course.map(withoutNew))?.newest).toBeNull();
  expect(inTalk(byRima.map(withoutNew))?.newest).toBeNull();
});

test('one that was chosen for talks is only for talks', () => {
  const lines = withChosen(withNew(course, ofTalk, said('new')), ofTalk, said('new'));
  expect(lines[0]).toMatchObject({ recording: null, newRecordings: 1 });
  expect(inTalk(lines)).toMatchObject({ recording: { hash: 'new' }, newRecordings: 0, newest: null });
});

test('one that was chosen for everywhere also fills a gap in a talk', () => {
  expect(inTalk(withChosen(course, ordinary, said('new')))?.recording?.hash).toBe('new');
  expect(inTalk(withChosen(course, ordinary, said('new', { voice: 'alice' })))?.recording).toBeNull();
  const own = withChosen(course, ofTalk, said('own'));
  expect(inTalk(withChosen(own, ordinary, said('new')))?.recording?.hash).toBe('own');
});

test('only a choice for everywhere can change a line of a talk that has a sound', () => {
  expect(mayChangeTalks([tea, talk], ordinary)).toBe(true);
  expect(mayChangeTalks([tea, talk], ofTalk)).toBe(false);
  expect(mayChangeTalks(course, ordinary)).toBe(false);
  expect(mayChangeTalks([tea, talk], { ...ordinary, lt: 'Ačiū.' })).toBe(false);
});
