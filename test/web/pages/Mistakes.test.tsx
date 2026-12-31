import { course } from '@test/helpers/engine';
import { renderAt } from '@test/helpers/renderAt';
import { snapshotOf } from '@test/helpers/snapshot';
import { kate } from '@test/helpers/words';
import { act, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { Mistake } from '@/app/services';
import { whenMissed } from '@/pages/Mistakes';

const progress = { learner: crypto.randomUUID() };
const load = { word: async () => ({ forms: [kate], uses: [] }) };
const phrase = course.items.find((item) => item.kind === 'phrase' && /(^| )katė/i.test(item.lt));
const missed = (itemId: string, exercise: string, given: string): Mistake => ({
  itemId,
  exercise,
  given,
  at: new Date().toISOString(),
});

test.each([
  ['a picture', missed('w-kate', 'picture', 'w-suo'), 'You picked šuo today. šuo is “dog”.'],
  ['a meaning', missed('w-kate', 'word', 'w-suo'), 'You picked dog today. “dog” is šuo.'],
  ['a typed word', missed('w-kate', 'dictation', 'kiaute'), 'You wrote kiaute today.'],
  ['a letter', missed('l-kate', 'letter', 'e'), 'You picked e today.'],
  ['an ending', missed('d-cukraus', 'ending', 'ų'), 'You picked cukrų today. cukrų is the accusative.'],
])('%s that was wrong is shown with what they answered', async (_, mistake, text) => {
  await renderAt('/words/w-kate', { progress, load, findMistakes: async () => [mistake] });
  const heading = await screen.findByRole('heading', { name: 'Where you missed it' });
  expect(heading.parentElement).toHaveTextContent(text);
});

test('the line is there with its meaning, and the ending apart', async () => {
  const itemId = phrase?.id ?? '';
  await renderAt('/words/w-kate', {
    progress,
    load: { word: async () => ({ forms: [kate], uses: [{ itemId, form: 'katė' }] }) },
    findMistakes: async () => [missed(itemId, 'sentence', 'katė mano')],
  });
  const heading = await screen.findByRole('heading', { name: 'Where you missed it' });
  const list = heading.parentElement as HTMLElement;
  expect(list).toHaveTextContent(phrase?.en ?? '-');
  expect(within(list).getByText('tė').tagName).toBe('B');
});

test.each([
  ['without mistakes', async () => []],
  ['without a connection', async () => Promise.reject(new Error('No connection'))],
  ['for a line that has left the course', async () => [missed('w-gone', 'typing', 'katė')]],
  ['for a picked word that has left it', async () => [missed('w-kate', 'picture', 'w-gone')]],
])('%s, the part is left out', async (_, findMistakes) => {
  await renderAt('/words/w-kate', { progress, load, findMistakes });
  expect(await screen.findByRole('heading', { name: 'All its forms' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Where you missed it' })).toBeNull();
});

test('whoever signs in next doesn’t see the answers of the one before', async () => {
  const theirs = [missed('w-kate', 'typing', 'kiaute')];
  const findMistakes = vi.fn(async () => theirs);
  const { store } = await renderAt('/words/w-kate', { progress, load, findMistakes });
  expect(await screen.findByText('kiaute')).toBeInTheDocument();
  findMistakes.mockResolvedValue([]);
  act(() => store.takeOver(snapshotOf('other'), true));
  await waitFor(() => expect(screen.queryByText('kiaute')).toBeNull());
});

test('the day is one of the calendar', () => {
  const now = new Date(2026, 11, 28, 9).getTime(); // A Monday
  const before = (days: number, hour = 22) => new Date(2026, 11, 28 - days, hour).getTime();
  expect(whenMissed(before(0, 8), now)).toBe('today');
  expect(whenMissed(before(1), now)).toBe('yesterday');
  expect(whenMissed(before(6), now)).toBe('on Tuesday');
  expect(whenMissed(before(7), now)).toBe('on 21 December');
  expect(whenMissed(before(365), now)).toBe('on 28 December 2025');
});

test('the server is only asked once it knows them', async () => {
  const findMistakes = vi.fn(async () => [missed('w-kate', 'typing', 'kiaute')]);
  const { store } = await renderAt('/words/w-kate', { load, findMistakes });
  expect(await screen.findByRole('heading', { name: 'All its forms' })).toBeInTheDocument();
  expect(findMistakes).not.toHaveBeenCalled();
  act(() => store.takeOver(snapshotOf('someone'), true));
  expect(await screen.findByText('kiaute')).toBeInTheDocument();
});
