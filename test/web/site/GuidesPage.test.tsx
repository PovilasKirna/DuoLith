import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { GuidesPage } from '@/site/GuidesPage';
import { type Guide, guides } from '@/site/guides';

/** As many guides as it takes, each a day newer than the one before. */
const many = (count: number): Guide[] =>
  Array.from({ length: count }, (_, n) => ({
    ...(guides[0] as Guide),
    path: `/guides/${n + 1}`,
    name: `Guide ${n + 1}`,
    added: `2027-02-${String(n + 1).padStart(2, '0')}`,
  }));

const shown = () =>
  within(screen.getByRole('main'))
    .getAllByRole('heading', { level: 2 })
    .map(({ textContent }) => textContent);

const search = (text: string) => userEvent.type(screen.getByRole('searchbox'), text);

test('the newest guide comes first, and each one leads to its page', () => {
  render(<GuidesPage />);
  expect(shown()).toEqual(['Stress', 'The seven cases', 'Numbers', 'The alphabet', 'Greetings']);
  const newest = screen.getByRole('link', { name: /^Newest/ });
  expect(newest).toHaveAttribute('href', '/guides/stress');
  expect(newest).toHaveTextContent('Sounds · 1 Jan 2027');
  expect(screen.getByRole('status')).toHaveTextContent('5 guides');
  expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
});

test.each([
  ['ending', ['The seven cases', 'Numbers', 'Stress']],
  ['aciu', ['Greetings']],
  ['AČIŪ!', ['Greetings']],
  ['ending table', ['The seven cases']],
  ['genit', ['The seven cases']],
])('a search for “%s” finds %j', async (text, found) => {
  render(<GuidesPage />);
  await search(text);
  expect(shown()).toEqual(found);
  expect(screen.queryByText('Newest')).not.toBeInTheDocument();
});

test('when nothing is found, one button brings all guides back', async () => {
  render(<GuidesPage />);
  await search('weather');
  expect(screen.getByRole('status')).toHaveTextContent('No guides about “weather”');
  await userEvent.click(screen.getByRole('button', { name: 'Show all guides' }));
  expect(shown()).toHaveLength(5);
  expect(screen.getByRole('searchbox')).toHaveValue('');
  expect(screen.getByRole('searchbox')).toHaveFocus();
});

test('spaces and signs alone are no search', async () => {
  render(<GuidesPage />);
  await search(' ?');
  expect(screen.getByRole('status')).toHaveTextContent(/^5 guides$/);
});

test('each guide is on one page, with six after the newest', () => {
  const all = many(14);
  const onPages = [1, 2, 3].map((page) => {
    const { unmount } = render(<GuidesPage page={page} all={all} />);
    const names = shown();
    unmount();
    return names;
  });
  expect(onPages.map(({ length }) => length)).toEqual([7, 6, 1]);
  expect(onPages.flat()).toEqual(all.map(({ name }) => name).reverse());
});

test('a page leads to the ones around it', () => {
  render(<GuidesPage page={2} all={many(14)} />);
  const pages = within(screen.getByRole('navigation', { name: 'Pages' }));
  expect(pages.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
    ['Previous', '/guides'],
    ['Page 1', '/guides'],
    ['Page 3', '/guides/page/3'],
    ['Next', '/guides/page/3'],
  ]);
  expect(pages.getByText('2')).toHaveAttribute('aria-current', 'page');
});

test('a search looks through all pages', async () => {
  render(<GuidesPage page={2} all={many(14)} />);
  await search('guide');
  expect(shown()).toHaveLength(14);
  expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
});
