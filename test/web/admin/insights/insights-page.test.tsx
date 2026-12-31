import { fakeAccount } from '@test/helpers/fakes';
import { renderAt } from '@test/helpers/renderAt';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { HardLine, Week } from '@/api/admin';
import { noAnswers, ONA } from '../lines';

const week = (monday: string, learners: number, more: Partial<Week> = {}): Week => ({
  ...{ monday, learners, newLearners: 0, backFromLastWeek: 0, lessonsFinished: 0, percentRight: null },
  ...more,
});
const hard = (id: string, percentRight: number, more: Partial<HardLine> = {}): HardLine => ({
  ...{ id, lt: `Lietuviškai ${id}`, en: `English ${id}`, topic: 'Maistas', level: 1 },
  ...{ exercise: 'typing', firstTries: 40, percentRight, mistake: null, ...more },
});

let server: { weeks: Week[]; lines: Record<string, HardLine[] | 'broken'>; asked: string[] };

beforeEach(() => {
  server = {
    weeks: [
      week('2026-12-07', 0),
      week('2026-12-14', 18, { percentRight: 63 }),
      week('2026-12-21', 47, { newLearners: 12, backFromLastWeek: 24, lessonsFinished: 186 }),
      week('2026-12-28', 3),
    ],
    lines: {
      '?weeks=8': [
        hard('pieno', 48, { exercise: 'ending', mistake: 'ą', firstTries: 62 }),
        hard('ledus', 57, { level: 2 }),
      ],
      '?weeks=0': [],
      '': [hard('senas', 12)],
    },
    asked: [],
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function open(address = '/admin/insights') {
  vi.stubGlobal('fetch', async (request: Request) => {
    const { pathname, search } = new URL(request.url);
    if (pathname === '/api/admin/me')
      return Response.json({ learner: ONA, name: 'Ona', role: 'editor', rights: ['see-insights'] });
    if (pathname === '/api/admin/insights/weeks') return Response.json(server.weeks);
    if (pathname === '/api/admin/answers') return Response.json(noAnswers);
    server.asked.push(search);
    const lines = server.lines[search];
    return lines === 'broken' ? new Response(null, { status: 500 }) : Response.json(lines);
  });
  const rendered = await renderAt(address, { wide: true, account: fakeAccount(null).service });
  await screen.findByRole('heading', { name: 'Insights' });
  return rendered;
}
const rowsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));
const hardLines = () => {
  const table = within(screen.getByRole('region', { name: 'Hardest lines' })).queryByRole('table');
  return table ? rowsOf(table) : [];
};
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('the last full week is in numbers, and the running one isn’t in the charts', async () => {
  await open();
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    '47 learners last week',
    '12 of them new',
    '24 came back from the week before',
    '186 lessons finished',
  ]);
  const learners = within(screen.getByRole('region', { name: 'Learners each week' })).getByRole('table');
  expect(rowsOf(learners)).toEqual([
    ['14 Dec', '18'],
    ['21 Dec', '47'],
  ]);
  const right = within(screen.getByRole('region', { name: /^First tries right/ })).getByRole('table');
  expect(rowsOf(right)).toEqual([
    ['14 Dec', '63%'],
    ['21 Dec', 'Too few answers'],
  ]);
});

test('the numbers of a chart can also be seen as a table', async () => {
  await open();
  const chart = within(screen.getByRole('region', { name: 'Learners each week' }));
  expect(chart.getByRole('table')).toHaveClass('sr-only');
  await userEvent.click(chart.getByRole('button', { name: /^Numbers/ }));
  expect(chart.getByRole('table')).not.toHaveClass('sr-only');
  expect(chart.getByRole('button', { name: /^Chart/ })).toBeInTheDocument();
});

test('with very little data there are no charts, only this week so far', async () => {
  server.weeks = [week('2026-12-21', 0), week('2026-12-28', 3)];
  await open();
  expect(screen.getByText('There are too few weeks yet to see how it changes.')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('3 learners this week so far');
  expect(screen.queryByRole('region', { name: 'Learners each week' })).not.toBeInTheDocument();
});

test('hard lines have their mistake, and can be narrowed down', async () => {
  await open();
  await waitFor(() =>
    expect(hardLines()).toEqual([
      ['Lietuviškai pienoEnglish pieno', 'Ending', '48%', 'ą', '62'],
      ['Lietuviškai ledusEnglish ledus', 'Typing', '57%', '', '40'],
    ]),
  );
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Exercise' }), 'Ending');
  await waitFor(() => expect(hardLines()).toHaveLength(1));
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Level' }), 'Level 2');
  expect(await screen.findByText('No line fits that.')).toBeInTheDocument();
  expect(server.asked).toEqual(['?weeks=8']);
});

test('another period asks the server again, and stands in the address', async () => {
  const { path } = await open();
  await waitFor(() => expect(hardLines()).toHaveLength(2));
  await press('All time');
  await waitFor(() => expect(hardLines()).toEqual([expect.arrayContaining(['12%'])]));
  expect(path()).toBe('/admin/insights');
  await press('This week');
  expect(await screen.findByText(/after ten first tries/)).toBeInTheDocument();
  expect(server.asked).toEqual(['?weeks=8', '', '?weeks=0']);
});

test('the address opens the same lines again', async () => {
  await open('/admin/insights?period=all&exercise=nonsense');
  await waitFor(() => expect(hardLines()).toHaveLength(1));
  expect(screen.getByRole('button', { name: 'All time', pressed: true })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Exercise' })).toHaveDisplayValue('All exercises');
});

test('only ten lines at first', async () => {
  server.lines['?weeks=8'] = Array.from({ length: 12 }, (_, at) => hard(`l${at}`, at));
  await open();
  await waitFor(() => expect(hardLines()).toHaveLength(10));
  await press('Show all 12');
  expect(hardLines()).toHaveLength(12);
});

test('lines that didn’t load can be asked for again', async () => {
  server.lines['?weeks=8'] = 'broken';
  await open();
  expect(await screen.findByText('That didn’t load. Try again.')).toBeInTheDocument();
  server.lines['?weeks=8'] = [hard('ledus', 57)];
  await press('Try again');
  await waitFor(() => expect(hardLines()).toHaveLength(1));
});
