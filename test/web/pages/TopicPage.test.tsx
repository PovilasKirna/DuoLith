import { course, gerti, withSyllables } from '@test/helpers/engine';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { findTopic } from '@/layout/coursePath';
import { groupTips, splitTip } from '@/pages/tipGroups';
import type { Drill, Topic } from '@/types';

const drills = course.items.filter((item): item is Drill => item.kind === 'drill');

test('shows the phrases first, then the tips by grammar form', async () => {
  await renderAt('/topic/parduotuve');
  await screen.findByRole('heading', { level: 1, name: 'Esu parduotuvėje' });
  expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
    'Esu parduotuvėje',
    'Phrases',
    'Grammar',
    'Genitive',
    'Accusative',
    'Instrumental',
    'Masculine, feminine and plural',
  ]);
});

test('a table is there with all its forms', async () => {
  const topic = async () => ({ topic: findTopic(course, 'parduotuve')?.topic as Topic, items: [gerti] });
  await renderAt('/topic/parduotuve', { load: { topic } });
  const heading = await screen.findByRole('heading', { name: 'gerti, to drink' });
  const table = within(heading.parentElement as HTMLElement);
  expect(table.getAllByRole('row').map((row) => row.textContent)).toEqual([
    'WhoNow',
    'ašgeriu',
    'tugeri',
    'jis, jigeria',
    'mesgeriame',
    'jūsgeriate',
  ]);
});

test('forms with the same letters show which part is louder', async () => {
  const items = [
    withSyllables('d-negeriu', 'Negeriu kav[os].', ['ka', 'vos'], 1),
    withSyllables('d-dvi', 'Dvi kav[os].', ['ka', 'vos'], 0),
    course.item('d-cukraus'),
  ];
  const topic = async () => ({ topic: findTopic(course, 'parduotuve')?.topic as Topic, items });
  await renderAt('/topic/parduotuve', { load: { topic } });
  const heading = await screen.findByRole('heading', { name: 'Same letters, another stress' });
  const lines = within(heading.closest('section') as HTMLElement).getAllByRole('listitem');
  expect(lines.map((line) => line.textContent)).toEqual([
    expect.stringContaining('In parts: ka, vos. Part 2, vos, is louder.'),
    expect.stringContaining('In parts: ka, vos. Part 1, ka, is louder.'),
  ]);
});

test('plays a phrase', async () => {
  const { sound } = await renderAt('/topic/parduotuve');
  await userEvent.click(await screen.findByRole('button', { name: 'Listen to Kiek kainuoja?' }));
  expect(sound.say).toHaveBeenCalledWith('2p-kiek-kainuoja');
});

test('starts the next lesson of the topic, and goes back to its level', async () => {
  const { path } = await renderAt('/topic/parduotuve', { done: ['parduotuve-1'] });
  expect(await screen.findByRole('link', { name: 'Start lesson' })).toHaveAttribute(
    'href',
    '/lesson/parduotuve-p1',
  );
  await userEvent.click(screen.getByRole('link', { name: 'Back to the lessons' }));
  await waitFor(() => expect(path()).toBe('/learn/2'));
});

test('a section further on than the next one can be read, but not started', async () => {
  await renderAt('/topic/seima');
  await screen.findByRole('heading', { level: 1, name: 'Mano šeima' });
  expect(screen.queryByRole('link', { name: 'Start lesson' })).not.toBeInTheDocument();
});

test('every drill in the course lands in one group', () => {
  const groups = groupTips(drills);
  expect(groups.flatMap((group) => group.drills)).toHaveLength(drills.length);
  const letters = groups.find((group) => group.heading === 'Letters');
  expect(letters?.drills.every(({ id }) => id.startsWith('l-'))).toBe(true);
});

test('marks the Lithuanian words in a tip', () => {
  const lithuanian = (tip: string, line: string) =>
    splitTip(tip, line).flatMap((part) => (part.lithuanian ? [part.text] : []));
  expect(lithuanian('be (without) takes the genitive: cukrus becomes cukraus.', 'Kava be cukraus.')).toEqual([
    'be',
    'cukrus',
    'cukraus',
  ]);
  for (const { tip, lt } of drills)
    expect(
      splitTip(tip, lt)
        .map(({ text }) => text)
        .join(''),
    ).toBe(tip);
});
