import { course } from '@test/helpers/engine';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { findTopic } from '@/layout/coursePath';
import { MomentProvider } from '@/moments/MomentProvider';
import { type Moment, useMoment } from '@/moments/useMoment';
import type { Topic } from '@/types';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const topic = (id: string) => findTopic(course, id)?.topic as Topic;
const moments: [Moment, string, number][] = [
  [{ kind: 'gold' }, 'Gold!', 2150],
  [{ kind: 'hard', from: { x: 100, y: 200 } }, 'No mistakes for gold', 1900],
  [{ kind: 'lost' }, 'Gold is gone. Keep going!', 1400],
  [{ kind: 'five' }, '5 in a row!', 1500],
  [
    { kind: 'section', level: 1, done: topic('raides'), next: topic('labas') },
    'Section done: Letters. Next: Hello, my name is….',
    2100,
  ],
];

function Page({ moment, then }: { moment: Moment; then: () => unknown }) {
  const show = useMoment();
  return (
    <button type="button" onClick={() => show(moment, then)}>
      Continue
    </button>
  );
}

function start(moment: Moment = { kind: 'five' }, then: () => unknown = vi.fn()) {
  const onKey = vi.fn();
  render(
    <StrictMode>
      <MomentProvider>
        <Page moment={moment} then={then} />
      </MomentProvider>
    </StrictMode>,
  );
  window.addEventListener('keydown', onKey);
  fireEvent.click(screen.getByRole('button'));
  return { then, onKey };
}
const picture = () => document.querySelector('[data-moment]');
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test.each(moments)(
  '$0.kind says what it shows, brings the next page and goes by itself',
  async (moment, words, length) => {
    const { then } = start(moment);
    expect(picture()).toBeInTheDocument();
    expect(document.querySelector('[aria-live]')).toHaveTextContent(words);
    await wait(1200);
    expect(then).not.toHaveBeenCalled();
    await wait(length - 1201);
    expect(then).toHaveBeenCalledOnce();
    expect(picture()).toBeInTheDocument();
    await wait(1);
    expect(picture()).not.toBeInTheDocument();
    expect(document.querySelector('[aria-live]')).toBeEmptyDOMElement();
    expect(then).toHaveBeenCalledOnce();
  },
);

test('a tap leaves out the rest', async () => {
  const { then } = start();
  fireEvent.click(picture() as Element);
  expect(picture()).not.toBeInTheDocument();
  expect(then).toHaveBeenCalledOnce();
  await wait(3000);
  expect(then).toHaveBeenCalledOnce();
});

test.each(['Enter', ' ', 'Escape'])('so does the key "%s", which the page does not get', (key) => {
  const { then, onKey } = start();
  fireEvent.keyDown(screen.getByRole('button'), { key });
  expect(picture()).not.toBeInTheDocument();
  expect(then).toHaveBeenCalledOnce();
  expect(onKey).not.toHaveBeenCalled();
});

test('a key that is held down, or that would pick an answer, does nothing', () => {
  const { then, onKey } = start();
  fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
  fireEvent.keyDown(document.body, { key: '1' });
  expect(picture()).toBeInTheDocument();
  expect(then).not.toHaveBeenCalled();
  expect(onKey).not.toHaveBeenCalled();
});

test('it stays until the next page has loaded, also when that fails', async () => {
  let fail = (_: Error) => {};
  start({ kind: 'five' }, () => new Promise((_, reject) => (fail = reject)));
  await wait(10_000);
  expect(picture()).toBeInTheDocument();
  fail(new Error('no connection'));
  await wait(200);
  expect(picture()).not.toBeInTheDocument();
});

test('after the last section of a level there is no next one', () => {
  start({ kind: 'section', level: 1, done: topic('raides'), next: null });
  expect(picture()).toHaveTextContent('Raidės');
  expect(document.querySelector('[aria-live]')).toHaveTextContent('Section done: Letters.');
});
