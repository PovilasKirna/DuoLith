import { renderAt } from '@test/helpers/renderAt';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

const shown = () =>
  screen.queryAllByRole('listitem').map((row) => row.querySelector('[lang=lt]')?.textContent);

test('search ignores diacritics and looks in both languages', async () => {
  await renderAt('/words', { done: ['raides-1', 'raides-2'] });
  const search = await screen.findByRole('searchbox');
  await userEvent.type(search, 'suo');
  expect(shown()).toEqual(['šuo']);
  await userEvent.clear(search);
  await userEvent.type(search, 'Žuvis');
  expect(shown()).toEqual(['žuvis']);
  await userEvent.clear(search);
  await userEvent.type(search, 'hedge');
  expect(shown()).toEqual(['ežys']);
  await userEvent.type(search, 'zzz');
  expect(screen.getByRole('status')).toHaveTextContent('No words match “hedgezzz”.');
});

test('the weakest words come first, and phrases have their own list', async () => {
  const items = {
    'w-kate': { strength: 4, dueAt: 1 },
    'w-suo': { strength: 1, dueAt: 1 },
    '2p-kiek-kainuoja': { strength: 2, dueAt: 1 },
    'd-pienu': { strength: 2, dueAt: 1 },
  };
  await renderAt('/words', { progress: { items } });
  expect(await screen.findByRole('button', { name: 'Words 2' })).toHaveAttribute('aria-pressed', 'true');
  expect(shown()).toEqual(['šuo', 'katė']);
  expect(screen.getByRole('img', { name: 'Strength 4 of 5' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Phrases 1' }));
  expect(shown()).toEqual(['Kiek kainuoja?']);
});

test('words that they said they know come last', async () => {
  const items = {
    'w-kate': { strength: 1, dueAt: 1, knownAt: 1 },
    'w-suo': { strength: 4, dueAt: 1 },
  };
  await renderAt('/words', { progress: { items } });
  expect(await screen.findByText('You know it')).toBeInTheDocument();
  expect(shown()).toEqual(['šuo', 'katė']);
  expect(screen.getAllByRole('img', { name: /^Strength/ })).toHaveLength(1);
});

test('the speaker says the word, and tells what a longer clip said', async () => {
  const { sound } = await renderAt('/words', {
    done: ['raides-1'],
    sound: {
      saysMore: (id) => (id === 'w-kate' ? { says: 'Čia yra katė.', meaning: 'Here is a cat.' } : null),
    },
  });
  await userEvent.click(await screen.findByRole('button', { name: 'Listen to katė' }));
  expect(sound.say).toHaveBeenCalledWith('w-kate');
  expect(await screen.findByText('Čia yra katė.')).toHaveAttribute('lang', 'lt');
});

test('says so when the device refuses to play', async () => {
  await renderAt('/words', { done: ['raides-1'], sound: { say: async () => false } });
  await userEvent.click(await screen.findByRole('button', { name: 'Listen to katė' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('There was no sound');
});

test('nothing learnt yet', async () => {
  await renderAt('/words');
  expect(await screen.findByText(/Your words will collect here/)).toBeInTheDocument();
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
});
