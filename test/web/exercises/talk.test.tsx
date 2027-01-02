import { atTheCafe } from '@test/helpers/engine';
import { fakeProgress, fakeSound, renderWith } from '@test/helpers/fakes';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type LinesPlayed, type Services, ServicesProvider, type Sound } from '@/app/services';
import { createCourse } from '@/engine/course';
import { LessonPlayer } from '@/player/LessonPlayer';
import type { Attempt, Step, StepOf, TalkWay, Verdict } from '@/types';

const { click, keyboard } = userEvent;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const lines = () => within(screen.getByRole('region', { name: 'The talk' })).getAllByRole('listitem');
const WHOLE = 'Listen to the whole talk';

const about = (way: TalkWay): StepOf<'talk'> => ({
  type: 'talk',
  itemId: atTheCafe.id,
  question: 0,
  options: ['Tea with milk', 'Tea without milk', 'Coffee without milk'],
  way,
});
const reply = (way: TalkWay): StepOf<'reply'> => ({
  type: 'reply',
  itemId: atTheCafe.id,
  question: 1,
  options: ['Štai jūsų sąskaita.', 'Ko norėtumėte?', 'Be pieno, prašau.'],
  way,
});

/** A talk that plays until the test says that it has ended. */
function withSound(recordings: (string | null)[] = ['a', 'b', 'c', 'd']) {
  let end: (result: LinesPlayed) => void = () => {};
  const playLines = vi.fn<Sound['playLines']>(
    () =>
      new Promise((resolve) => {
        end = resolve;
      }),
  );
  const sound = { ...fakeSound(), linesOf: () => recordings, playLines };
  return {
    sound,
    playLines,
    reach: (line: number) => act(() => playLines.mock.lastCall?.[1]?.onLine?.(line)),
    end: (result: LinesPlayed) => act(async () => end(result)),
  };
}

type Props = {
  step: Step;
  onCheck?: (verdict: Verdict, attempt: Attempt) => void;
  onPauseListening?: () => void;
};

/** Stands in for the lesson, and keeps the verdict. */
function Host({ step, onCheck, onPauseListening = () => {} }: Props) {
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  return (
    <LessonPlayer
      step={step}
      position={0}
      repeat={false}
      repeatsMisses
      progress={0.9}
      hearts={5}
      run={0}
      verdict={verdict}
      onCheck={(next, attempt) => {
        onCheck?.(next, attempt);
        setVerdict(next);
      }}
      onContinue={() => {}}
      onQuit={() => {}}
      onPauseListening={onPauseListening}
    />
  );
}

const pausedListening = () => fakeProgress({ noListeningUntil: Date.now() + 60_000 });

/** Keeps the pause too, as the store of the app does. */
function PausingHost({ services, step }: { services: Services; step: Step }) {
  const [progress, setProgress] = useState(services.progress);
  return (
    <ServicesProvider services={{ ...services, progress }}>
      <Host step={step} onPauseListening={() => setProgress(pausedListening())} />
    </ServicesProvider>
  );
}

function show(step: Step, sound: Sound, talk = atTheCafe, progress = fakeProgress()) {
  const onCheck = vi.fn();
  const course = createCourse({ levels: [], items: [talk] });
  renderWith(<Host step={step} onCheck={onCheck} />, { course, sound, progress });
  return onCheck;
}

const scroll = vi.fn();
beforeEach(() => {
  Element.prototype.scrollIntoView = scroll;
});
afterEach(() => void scroll.mockClear());

test('the first time, it plays by itself and they read along', async () => {
  const { sound, playLines, reach, end } = withSound();
  show(about('along'), sound);
  expect(screen.getByRole('heading', { name: 'What does Ona want?' })).toBeInTheDocument();
  expect(screen.getByText('Norėčiau arbatos.')).toBeInTheDocument();
  expect(screen.queryByText('I’d like some tea.')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Can’t listen now' })).not.toBeInTheDocument();
  await waitFor(() => expect(playLines).toHaveBeenCalledOnce());
  expect(playLines.mock.lastCall?.[0]).toEqual(['a', 'b', 'c', 'd']);

  reach(1);
  expect(button('Norėčiau arbatos.')).toHaveClass('bg-pick');
  reach(2);
  expect(button('Norėčiau arbatos.')).not.toHaveClass('bg-pick');
  await end('played');
  expect(button('Su pienu ar be pieno?')).not.toHaveClass('bg-pick');
});

test('later they only hear it, and the text comes with the answer', async () => {
  const { sound } = withSound();
  const onCheck = show(about('heard'), sound);
  expect(screen.queryByText('Norėčiau arbatos.')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Listen to Ona' })).toHaveLength(2);
  expect(button('Can’t listen now')).toBeInTheDocument();

  await keyboard('2{Enter}');
  expect(onCheck).toHaveBeenCalledWith({ ok: true }, { exercise: 'talk', given: 'Tea without milk' });
  expect(sound.stop).toHaveBeenCalled();
  expect(screen.getByText('Norėčiau arbatos.')).toBeInTheDocument();
  expect(screen.getByText('I’d like some tea.')).toBeInTheDocument();
  expect(screen.getByText('Tea without milk.', { exact: false })).toBeInTheDocument();
  // The ones that nobody picked make room.
  expect(screen.queryByRole('button', { name: /Coffee/ })).not.toBeInTheDocument();
});

test('a wrong answer shows the right one too, and brings it into view', async () => {
  const { sound } = withSound();
  show(about('heard'), sound);
  await keyboard('1{Enter}');
  expect(button(/^Tea with milk ?, wrong$/)).toBeInTheDocument();
  expect(button(/^Tea without milk ?, right$/)).toBeInTheDocument();
  expect(screen.getByText('Not quite').parentElement).toHaveTextContent('It’s Tea without milk.');
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
});

test('a tap on a line plays only that one', async () => {
  const { sound, playLines, reach } = withSound();
  show(about('along'), sound);
  await click(button('Su pienu ar be pieno?'));
  expect(playLines.mock.lastCall?.[0]).toEqual(['c']);
  reach(0);
  expect(button('Su pienu ar be pieno?')).toHaveClass('bg-pick');
  // Nobody wants to hear all of it over the line that they tapped.
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(playLines).toHaveBeenCalledOnce();
  await click(button('Listen slowly'));
  expect(playLines.mock.lastCall).toMatchObject([['a', 'b', 'c', 'd'], { slow: true }]);
});

test('a reply: the talk stops before the missing line, and a picked one goes into it', async () => {
  const { sound, playLines } = withSound();
  const onCheck = show(reply('heard'), sound);
  expect(lines()).toHaveLength(4);
  expect(lines()[3]).toHaveTextContent('The missing line');
  await click(button(WHOLE));
  expect(playLines.mock.lastCall?.[0]).toEqual(['a', 'b', 'c']);

  await click(button('Be pieno, prašau.'));
  expect(lines()[3]).toHaveTextContent('Be pieno, prašau.');
  await click(button('Check'));
  expect(onCheck).toHaveBeenCalledWith({ ok: true }, { exercise: 'reply', given: 'Be pieno, prašau.' });
  expect(screen.getByText('Puiku!').parentElement?.parentElement).toHaveTextContent(
    'Be pieno, prašau. Without milk, please.',
  );
  await click(button(WHOLE));
  expect(playLines.mock.lastCall?.[0]).toEqual(['a', 'b', 'c', 'd']);
});

test('a wrong reply is crossed out, with the right one under it', async () => {
  const { sound } = withSound();
  show(reply('heard'), sound);
  await keyboard('1{Enter}');
  expect(lines()[3]).toHaveTextContent('Štai jūsų sąskaita., wrong');
  expect(lines()[3]).toHaveTextContent('Be pieno, prašau.Without milk, please., right');
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
});

test('a reply in the middle hides what comes after it, until the answer', async () => {
  const inTheMiddle = {
    ...atTheCafe,
    questions: [
      { question: 'What does Ona say?', answer: 'Norėčiau arbatos.', wrong: ['x', 'y'], replyTo: 1 },
    ],
  };
  const step: Step = { ...reply('written'), question: 0, options: ['x', 'Norėčiau arbatos.', 'y'] };
  show(step, withSound().sound, inTheMiddle);
  expect(lines()).toHaveLength(2);
  expect(screen.queryByText('Su pienu ar be pieno?')).not.toBeInTheDocument();
});

test('someone who can’t listen now reads it, without a speaker', () => {
  for (const recordings of [
    ['a', 'b', 'c', 'd'],
    [null, 'b', 'c', 'd'],
  ]) {
    show(reply('written'), withSound(recordings).sound, atTheCafe, pausedListening());
    expect(screen.getByText('Su pienu ar be pieno?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Listen|Su pienu/ })).not.toBeInTheDocument();
    cleanup();
  }
});

test('it doesn’t start any more once they say that they can’t listen now', async () => {
  const { sound, playLines } = withSound();
  const course = createCourse({ levels: [], items: [atTheCafe] });
  const { services } = renderWith(<br />, { course, sound });
  render(<PausingHost services={services} step={about('heard')} />);
  await click(button('Can’t listen now'));
  await new Promise((resolve) => setTimeout(resolve, 900));
  expect(playLines).not.toHaveBeenCalled();
});

test('when one line has no recording, nothing plays by itself, and the others can be tapped', async () => {
  const { sound, playLines } = withSound([null, 'b', 'c', 'd']);
  show(about('written'), sound);
  expect(screen.queryByRole('button', { name: 'Ko norėtumėte?' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: WHOLE })).not.toBeInTheDocument();
  await click(button('Norėčiau arbatos.'));
  expect(playLines.mock.calls.map(([hashes]) => hashes)).toEqual([['b']]);
});

test('when a recording is gone since the lesson began, the text is there', () => {
  show(about('heard'), withSound([null, 'b', 'c', 'd']).sound);
  expect(screen.getByText('Ko norėtumėte?')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: WHOLE })).not.toBeInTheDocument();
});

test('a device that refuses gets a hint, and then the first tap plays all of it', async () => {
  const { sound, playLines, end } = withSound();
  show(about('heard'), sound);
  await waitFor(() => expect(playLines).toHaveBeenCalledOnce());
  await end('refused');
  expect(screen.getByText('Tap the speaker to listen')).toBeInTheDocument();
  await click(screen.getAllByRole('button', { name: 'Listen to Ona' })[0] as HTMLElement);
  expect(playLines.mock.lastCall?.[0]).toEqual(['a', 'b', 'c', 'd']);
});

test('when a recording doesn’t load, the text is there', async () => {
  const { sound, playLines, end } = withSound();
  show(about('heard'), sound);
  await waitFor(() => expect(playLines).toHaveBeenCalledOnce());
  await end('missing');
  expect(screen.getByText('Norėčiau arbatos.')).toBeInTheDocument();
  expect(screen.getByText(/The sound didn’t load/)).toBeInTheDocument();
});
