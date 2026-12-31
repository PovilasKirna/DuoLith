import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LESSON_KEY } from '@/player/savedLesson';

const later = Date.now() + 1e9;
const saved = (strength: number) => ({ strength, dueAt: later });
const items = {
  'd-cukraus': saved(5),
  'c-citrinos': saved(2),
  '2d-neturiu-brolio': saved(1),
  'd-pienu': saved(5),
  'b-tu': saved(3),
};
const progress = { learner: crypto.randomUUID(), items };

test('each case has its count, and the weakest is offered for practice', async () => {
  await renderAt('/endings', { progress });
  const rows = await screen.findAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('Genitive ko?1 of 3 strong');
  expect(rows[1]).toHaveTextContent('Instrumental kuo?1 of 1 strong');
  expect(within(rows[2] as HTMLElement).queryByRole('link')).not.toBeInTheDocument();
  expect(rows[2]).toHaveTextContent('Not met yet');
  expect(screen.getByRole('link', { name: 'Practise the genitive' })).toHaveAttribute(
    'href',
    '/endings/genitive/practice',
  );

  await userEvent.click(screen.getByRole('button', { name: 'Verbs' }));
  expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Past yesterday0 of 1 strong');
  expect(screen.getByRole('link', { name: 'Practise the past' })).toBeInTheDocument();
});

test('one case shows when to use it, and what was missed', async () => {
  const mistake = {
    itemId: 'd-cukraus',
    exercise: 'ending',
    given: 'ų',
    at: new Date().toISOString(),
  };
  const asked: unknown[] = [];
  const { path } = await renderAt('/endings', {
    progress,
    findMistakes: async (about) => {
      asked.push(about);
      return [mistake];
    },
  });
  await userEvent.click(await screen.findByRole('link', { name: /Genitive/ }));
  expect(path()).toBe('/endings/genitive');
  expect(await screen.findByRole('heading', { level: 1, name: 'Genitive' })).toBeInTheDocument();
  expect(screen.getByText(/1 of your 3 lines is strong\.$/)).toBeInTheDocument();
  const uses = screen.getByRole('heading', { name: 'When you use it' }).parentElement as HTMLElement;
  const [ne, be] = within(uses).getAllByRole('listitem');
  expect(ne).toHaveTextContent('Saying no0 of 1 strongNeturiu brolio.');
  expect(be).toHaveTextContent('be (without)1 of 2 strongKava be cukraus.');

  const missed = (await screen.findByRole('heading', { name: 'Missed lately' })).parentElement as HTMLElement;
  expect(missed).toHaveTextContent('You picked cukrų today. cukrų is the accusative.');
  expect(within(missed).getByText('aus').tagName).toBe('B');
  expect(asked).toEqual([{ form: 'genitive' }]);

  await userEvent.click(screen.getByRole('link', { name: 'Back to your endings' }));
  expect(path()).toBe('/endings');
});

test('on a wide screen one of them is next to the list', async () => {
  const { path } = await renderAt('/endings', { progress, wide: true });
  expect(await screen.findByRole('heading', { level: 1, name: 'Your endings' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2, name: 'Genitive' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: /Instrumental/ }));
  expect(path()).toBe('/endings/instrumental');
  expect(screen.getByRole('heading', { level: 2, name: 'Instrumental' })).toBeInTheDocument();
  expect(screen.getByRole('link', { current: 'page', name: /Instrumental/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Verbs' }));
  expect(screen.getByRole('heading', { level: 2, name: 'Past' })).toBeInTheDocument();
});

test('the list goes with the address, also after Back', async () => {
  const { path, back } = await renderAt('/endings/genitive', { progress, wide: true });
  await userEvent.click(await screen.findByRole('button', { name: 'Verbs' }));
  await userEvent.click(screen.getByRole('link', { name: /Past/ }));
  expect(path()).toBe('/endings/past');
  await back();
  await waitFor(() => expect(path()).toBe('/endings/genitive'));
  expect(screen.getByRole('heading', { level: 2, name: 'Genitive' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Cases' })).toHaveAttribute('aria-pressed', 'true');
});

test('a window that gets narrow shows what the address says', async () => {
  const { makeNarrow } = await renderAt('/endings/genitive', { progress, wide: true });
  await userEvent.click(await screen.findByRole('button', { name: 'Verbs' }));
  makeNarrow();
  expect(screen.getByRole('heading', { level: 1, name: 'Genitive' })).toBeInTheDocument();
});

test('practises the weakest lines of a case first', async () => {
  const { path } = await renderAt('/endings/genitive', { progress });
  await userEvent.click(await screen.findByRole('link', { name: 'Practise the genitive' }));
  await waitFor(() => expect(path()).toBe('/endings/genitive/practice'));
  const { session } = JSON.parse(sessionStorage.getItem(LESSON_KEY) ?? '{}');
  expect(session.lesson.itemIds.slice(0, 3)).toEqual(['2d-neturiu-brolio', 'c-citrinos', 'd-cukraus']);
  expect(session.lesson.itemIds).toHaveLength(5);
});

test('a case that was never met has nothing to practise', async () => {
  const { path } = await renderAt('/endings/dative/practice', { progress });
  await waitFor(() => expect(path()).toBe('/endings/dative'));
  expect(await screen.findByText(/You haven’t met it yet\./)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /^Practise/ })).not.toBeInTheDocument();
});

test('someone new is sent to the lessons', async () => {
  await renderAt('/endings');
  expect(await screen.findByText(/^You haven’t met any of these yet\./)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to lessons' })).toBeInTheDocument();
});

test.each(['/endings/ergative', '/endings/toString', '/endings/ergative/practice'])(
  '%s is no form',
  async (address) => {
    await renderAt(address, { progress });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
  },
);
