import { renderAt } from '@test/helpers/renderAt';
import { screen } from '@testing-library/react';
import { expect, test } from 'vitest';

test('counts the lines for each kind of practice', async () => {
  const later = Date.now() + 1e9;
  const items = {
    'w-kate': { strength: 4, dueAt: 1 },
    'w-suo': { strength: 1, dueAt: later },
    '2p-kiek-kainuoja': { strength: 2, dueAt: later },
    'd-pienu': { strength: 0, dueAt: 1 },
  };
  await renderAt('/practise', { progress: { items } });
  expect(await screen.findByRole('heading', { name: '2 lines to review' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Review now' })).toHaveAttribute('href', '/practice/review');
  const link = (name: RegExp) => screen.getByRole('link', { name });
  expect(link(/^Weak spots.*2 lines$/)).toHaveAttribute('href', '/practice/weak');
  expect(link(/^Your endings/)).toHaveAttribute('href', '/endings');
  expect(link(/^Cards.*2 words$/)).toHaveAttribute('href', '/practice/cards');
  expect(link(/^Listening.*1 line$/)).toHaveAttribute('href', '/practice/listening');
});

test('a kind without lines can’t be opened', async () => {
  const items = { '2p-kiek-kainuoja': { strength: 1, dueAt: 1 } };
  await renderAt('/practise', { progress: { items }, sound: { canHear: () => false } });
  expect(await screen.findByRole('link', { name: /Weak spots/ })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Listening/ })).not.toBeInTheDocument();
});

test('a new learner is sent to the lessons', async () => {
  await renderAt('/practise');
  expect(await screen.findByRole('heading', { name: 'Nothing to review yet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Go to lessons' })).toBeInTheDocument();
});
