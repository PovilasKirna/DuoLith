import { course } from '@test/helpers/engine';
import { renderAt } from '@test/helpers/renderAt';
import { kate, senas } from '@test/helpers/words';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { whenBack } from '@/pages/WordPage';

const HOUR = 3_600_000;
const catPhrase = course.items.find((item) => item.kind === 'phrase' && /(^| )katė/i.test(item.lt));
const uses = catPhrase ? [{ itemId: catPhrase.id, form: 'katė' }] : [];
const load = { word: async () => ({ forms: [kate], uses }) };
const known = (hours: number) => ({
  items: { 'w-kate': { strength: 3, dueAt: Date.now() + hours * HOUR } },
});

test('a word opens from My words, and shows its forms and sentences', async () => {
  const { path } = await renderAt('/words', { done: ['raides-1'], load });
  await userEvent.click(await screen.findByRole('link', { name: /^katė/ }));
  expect(await screen.findByRole('heading', { level: 1, name: 'katė' })).toBeInTheDocument();
  expect(path()).toBe('/words/w-kate');
  expect(screen.getByText('cat, feminine')).toBeInTheDocument();
  const parts = screen.getByText(/^In parts/);
  expect(parts).toHaveTextContent('In parts: ka, tė. Part 2, tė, is louder.');

  const genitive = within(screen.getByRole('table')).getByRole('row', { name: 'Genitive katės kačių' });
  expect(within(genitive).getByText('čių').tagName).toBe('B');
  const sentence = screen.getByText('In sentences').parentElement as HTMLElement;
  expect(sentence).toHaveTextContent(catPhrase?.lt ?? '');
  expect(sentence).toHaveTextContent(catPhrase?.en ?? '');
  expect(sentence.querySelector('wbr'), 'a break inside the word').toBeNull();

  await userEvent.click(screen.getByRole('link', { name: 'Back to my words' }));
  expect(await screen.findByRole('heading', { name: 'My words' })).toBeInTheDocument();
});

test('the bars stay full, however long it can wait', async () => {
  await renderAt('/words/w-kate', { progress: { items: { 'w-kate': { strength: 9, dueAt: 1 } } } });
  expect(await screen.findByRole('img', { name: 'Strength 5 of 5' })).toBeInTheDocument();
});

test('how strong it is and when it comes back', async () => {
  await renderAt('/words/w-kate', { progress: known(96), load });
  expect(await screen.findByRole('img', { name: 'Strength 3 of 5' })).toBeInTheDocument();
  expect(screen.getByText('Back in 4 days')).toBeInTheDocument();
});

test('a word that they know stays out of practice until they take it back', async () => {
  const { progress } = await renderAt('/words/w-kate', { progress: known(-1), load });
  expect(progress().dueItems).toEqual(['w-kate']);

  await userEvent.click(await screen.findByRole('button', { name: 'I know this' }));
  const undo = screen.getByRole('button', { name: 'Undo' });
  expect(undo).toHaveFocus();
  expect(undo).toHaveAccessibleDescription('You know it, so it won’t come back.');
  expect(screen.queryByRole('button', { name: 'I know this' })).not.toBeInTheDocument();
  expect(progress().dueItems).toEqual([]);

  await userEvent.click(undo);
  expect(screen.getByRole('button', { name: 'I know this' })).toHaveFocus();
  expect(screen.getByRole('img', { name: 'Strength 3 of 5' })).toBeInTheDocument();
  expect(progress().dueItems).toEqual(['w-kate']);
});

test('nobody can know a word that they never met', async () => {
  await renderAt('/words/w-kate', { load });
  expect(await screen.findByRole('heading', { level: 1, name: 'katė' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'I know this' })).not.toBeInTheDocument();
});

test('the days are those of the calendar', () => {
  const evening = new Date(2026, 11, 28, 22).getTime();
  expect(whenBack(evening, evening)).toBe('Ready to review');
  expect(whenBack(evening + HOUR, evening)).toBe('Back later today');
  expect(whenBack(evening + 3 * HOUR, evening)).toBe('Back tomorrow');
  expect(whenBack(evening + 27 * HOUR, evening)).toBe('Back in 2 days');
  expect(whenBack(evening + 200 * 24 * HOUR, evening)).toBe('Back in 200 days');
});

test('it can be heard slowly', async () => {
  const { sound } = await renderAt('/words/w-kate', { progress: known(1), load });
  await userEvent.click(await screen.findByRole('button', { name: 'Listen slowly to katė' }));
  expect(sound.say).toHaveBeenCalledWith('w-kate', { slow: true });
});

test('what was heard on one page is gone on the next', async () => {
  const { go } = await renderAt('/words/w-kate', {
    load,
    sound: { saysMore: () => ({ says: 'Čia yra katė.', meaning: 'Here is a cat.' }) },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Listen to katė' }));
  expect(screen.getByText(/^You heard:/)).toBeInTheDocument();
  await go('/words/w-suo');
  expect(await screen.findByRole('heading', { level: 1, name: 'šuo' })).toBeInTheDocument();
  expect(screen.queryByText(/^You heard:/)).not.toBeInTheDocument();
});

test('an adjective has a table for each gender', async () => {
  await renderAt('/words/w-kate', { load: { word: async () => ({ forms: senas, uses: [] }) } });
  expect(await screen.findByRole('table', { name: 'With a masculine word' })).toHaveTextContent('seniems');
  expect(screen.getByRole('table', { name: 'With a feminine word' })).toHaveTextContent('senoms');
  expect(screen.getByText('cat')).toBeInTheDocument();
  expect(screen.queryByText('In sentences')).not.toBeInTheDocument();
});

test('a word that is taught in the plural only has that column', async () => {
  await renderAt('/words/w-kate', {
    load: { word: async () => ({ forms: [{ ...kate, one: null }], uses: [] }) },
  });
  expect(await screen.findByRole('columnheader', { name: 'Many' })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'One' })).not.toBeInTheDocument();
});

test('practises the word, and goes back to its page', async () => {
  const { path } = await renderAt('/words/w-kate', { progress: known(1), load });
  await userEvent.click(await screen.findByRole('link', { name: 'Practise this word' }));
  expect(await screen.findByRole('progressbar')).toBeInTheDocument();
  expect(path()).toBe('/words/w-kate/practice');
  await userEvent.click(screen.getByRole('button', { name: 'Quit lesson' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Leave' }));
  expect(await screen.findByRole('link', { name: 'Back to my words' })).toBeInTheDocument();
});

test('a word that was never met has nothing to practise', async () => {
  const { path } = await renderAt('/words/w-kate/practice', { load });
  expect(await screen.findByRole('heading', { level: 1, name: 'katė' })).toBeInTheDocument();
  expect(path()).toBe('/words/w-kate');
  expect(screen.queryByRole('link', { name: 'Practise this word' })).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /Strength/ })).not.toBeInTheDocument();
});

test.each(['/words/nothing', '/words/g-labas', '/words/g-labas/practice'])(
  '%s is no word',
  async (address) => {
    await renderAt(address, { progress: { items: { 'g-labas': { strength: 1, dueAt: 1 } } } });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
  },
);
