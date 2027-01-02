import { fakeSound, renderWith } from '@test/helpers/fakes';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import type { Report, Services } from '@/app/services';
import { judge } from '@/engine/judge';
import { withoutListening } from '@/engine/steps';
import { LessonPlayer, type LessonPlayerProps } from '@/player/LessonPlayer';
import type { Step, Verdict } from '@/types';

const letter: Step = { type: 'letter', itemId: 'l-suo', options: ['s', 'š', 'z', 'ž'] };
const ending: Step = { type: 'ending', itemId: 'd-cukraus', options: ['ų', 'aus', 'umi'] };
const picture: Step = { type: 'picture', itemId: 'c-kava', options: ['w-obuolys', 'c-kava'] };
const typing: Step = { type: 'typing', itemId: 'g-labas', heard: false };

const watched = () => ({ onCheck: vi.fn(), onContinue: vi.fn(), onQuit: vi.fn(), onPauseListening: vi.fn() });

/** Stands in for the lesson: keeps the verdict, and turns listening off when asked. */
function Host({ step, calls, ...rest }: Partial<LessonPlayerProps> & { step: Step; calls: Calls }) {
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [current, setCurrent] = useState(step);
  return (
    <LessonPlayer
      step={current}
      position={0}
      repeat={false}
      repeatsMisses
      progress={0.4}
      hearts={5}
      run={0}
      verdict={verdict}
      onCheck={(next, attempt) => {
        calls.onCheck(next, attempt);
        setVerdict(next);
      }}
      onContinue={calls.onContinue}
      onQuit={calls.onQuit}
      onPauseListening={() => {
        calls.onPauseListening();
        setCurrent(withoutListening(current));
      }}
      {...rest}
    />
  );
}
type Calls = ReturnType<typeof watched>;

function show(step: Step, props: Partial<LessonPlayerProps> = {}, services: Partial<Services> = {}) {
  const calls = watched();
  const { services: all } = renderWith(<Host step={step} calls={calls} {...props} />, { judge, ...services });
  return { ...calls, sound: all.sound, progress: all.progress };
}
const button = (name: string) => screen.getByRole('button', { name });
const { keyboard, click } = userEvent;

test('Check waits for an answer, then Continue takes its place and the focus', async () => {
  const { onCheck, onContinue, sound } = show(letter);
  expect(button('Check')).toBeDisabled();
  await click(button('š'));
  await click(button('Check'));
  expect(onCheck).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ ok: true }), {
    exercise: 'letter',
    given: 'š',
  });
  expect(sound.effect).toHaveBeenCalledWith('right');
  expect(screen.getByText('means dog.', { exact: false })).toBeInTheDocument();
  expect(button('Continue')).toHaveFocus();
  await click(button('Continue'));
  expect(onContinue).toHaveBeenCalledOnce();
});

test('a wrong ending shows the answer, the rule, a speaker and what happens next', async () => {
  const { sound } = show(ending);
  await keyboard('1{Enter}');
  const message = screen.getByText('Not quite').parentElement;
  expect(message).toHaveTextContent('Kava be cukraus.');
  expect(message).toHaveTextContent('cukrų is the accusative.');
  expect(message).toHaveTextContent('You’ll see it again at the end.');
  expect(sound.say).not.toHaveBeenCalled();
  await click(button('Listen'));
  expect(sound.say).toHaveBeenCalledExactlyOnceWith('d-cukraus');
});

test('number keys pick, Enter checks and then continues', async () => {
  const { onCheck, onContinue } = show(letter);
  await keyboard('{Enter}');
  expect(onCheck).not.toHaveBeenCalled();
  await keyboard('2{Enter}');
  expect(onCheck).toHaveBeenCalledOnce();
  await keyboard('{Enter}');
  expect(onContinue).toHaveBeenCalledOnce();
});

test('Enter presses an option reached with Tab, and checks once it is picked', async () => {
  const { onCheck } = show(letter);
  button('š').focus();
  await keyboard('{Enter}');
  expect(button('š')).toHaveAttribute('aria-pressed', 'true');
  expect(onCheck).not.toHaveBeenCalled();
  await keyboard('{Enter}');
  expect(onCheck).toHaveBeenCalledOnce();
});

test('Enter in the text field checks, and the typed line is said once afterwards', async () => {
  const { onCheck, sound } = show(typing);
  await userEvent.type(screen.getByLabelText('Your answer'), 'labas{Enter}');
  expect(onCheck).toHaveBeenCalledOnce();
  expect(sound.say).not.toHaveBeenCalled();
  await waitFor(() => expect(sound.say).toHaveBeenCalledExactlyOnceWith('g-labas'));
});

test('missing marks are right, and the sentence is there once', async () => {
  show({ type: 'typing', itemId: 'p-geros', heard: false });
  await userEvent.type(screen.getByLabelText('Your answer'), 'aciu geros dienos{Enter}');
  const bar = (await screen.findByText('Puiku!')).closest('[role=status]');
  expect(bar).toHaveTextContent('Puiku! Thank you! Have a nice day! Watch the letters: Ačiū! Geros dienos!');
  expect(screen.getByText('Ačiū! Geros dienos!')).toHaveAttribute('lang', 'lt');
});

test('a wrong picture is followed by the right word', async () => {
  const { sound } = show(picture);
  await keyboard('1{Enter}');
  await waitFor(() => expect(vi.mocked(sound.say).mock.calls).toEqual([['w-obuolys'], ['c-kava']]));
});

test('when the device refuses the line after the answer, the bar offers a speaker', async () => {
  show(typing, {}, { sound: { ...fakeSound(), say: vi.fn(async () => false) } });
  await userEvent.type(screen.getByLabelText('Your answer'), 'labas{Enter}');
  expect(await screen.findByText('Tap the speaker to listen.')).toBeInTheDocument();
  expect(button('Listen')).toBeInTheDocument();
});

test('says what was heard when a clip says more than its line', async () => {
  const more = { says: 'Čia yra kava', meaning: 'Here is coffee' };
  show(picture, {}, { sound: { ...fakeSound(), saysMore: () => more } });
  await keyboard('2{Enter}');
  expect(screen.getByText('Puiku!').closest('[role=status]')).toHaveTextContent(
    'You hear “Čia yra kava” (Here is coffee).',
  );
});

test('Can’t listen now ends the question, and Continue shows it without sound', async () => {
  const { onPauseListening, onContinue } = show(letter);
  await click(button('Can’t listen now'));
  expect(onPauseListening).toHaveBeenCalledOnce();
  expect(screen.getByText('No listening for an hour')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Which letter do you hear?' })).toBeInTheDocument();
  await click(button('Continue'));
  expect(screen.getByRole('heading', { name: 'Choose the letter' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Can’t listen now' })).toBeNull();
  expect(onContinue).not.toHaveBeenCalled();
});

test('Type it instead swaps the tiles for a text field', async () => {
  const { onCheck } = show({ type: 'tapHear', itemId: 'g-labas', tiles: ['labas', 'namas'] });
  await click(button('Type it instead'));
  await userEvent.type(screen.getByLabelText('Your answer'), 'labas{Enter}');
  expect(onCheck).toHaveBeenCalledWith(expect.objectContaining({ ok: true }), {
    exercise: 'dictation',
    given: 'labas',
  });
});

test('quitting asks first', async () => {
  const { onQuit, onCheck, progress } = show(letter);
  await click(button('š'));
  await click(button('Quit lesson'));
  expect(screen.getByRole('dialog', { name: 'Leave now?' })).toBeInTheDocument();
  await click(button('Keep learning'));
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(button('Quit lesson')).toHaveFocus());
  expect(onQuit).not.toHaveBeenCalled();
  expect(progress.leaveEarly).not.toHaveBeenCalled();
  await click(button('Quit lesson'));
  await click(button('Leave'));
  expect(onQuit).toHaveBeenCalledOnce();
  expect(progress.leaveEarly).toHaveBeenCalledOnce();
  expect(onCheck).not.toHaveBeenCalled();
});

test('labels a new word, a repeat and a run of five', () => {
  show(picture, { run: 5 });
  expect(screen.getByText('New word')).toBeInTheDocument();
  expect(screen.getByText('5 in a row')).toBeInTheDocument();
});

test('a repeat is labelled, and practice shows no hearts', () => {
  show(picture, { repeat: true, hearts: null });
  expect(screen.getByText('One you missed')).toBeInTheDocument();
  expect(screen.queryByText('New word')).toBeNull();
  expect(screen.queryByText(/hearts? left/)).toBeNull();
});

test('a wrong answer can be reported, and the lesson waits', async () => {
  const sendReport = vi.fn(async (_: Report) => true);
  const { onContinue } = show(typing, { answerId: 'an-answer' }, { sendReport });
  await keyboard('Labai{Enter}');
  await click(button('Report a mistake'));
  expect(screen.getByRole('dialog', { name: 'What’s wrong?' })).toBeInTheDocument();
  expect(button('Send')).toBeDisabled();
  await click(button('My answer should be right'));
  await click(button('Send'));
  expect(sendReport).toHaveBeenCalledExactlyOnceWith({
    id: expect.any(String),
    itemId: 'g-labas',
    exercise: 'typing',
    problem: 'Answer',
    answerId: 'an-answer',
  });
  expect(screen.getByRole('dialog', { name: 'Thank you' })).toBeInTheDocument();
  expect(button('Go on')).toHaveFocus();
  await click(button('Go on'));
  expect(onContinue).not.toHaveBeenCalled();
  await waitFor(() => expect(button('Report a mistake')).toHaveFocus());
});

test('a report that didn’t arrive is sent again as the same one', async () => {
  const sendReport = vi.fn(async (_: Report) => true);
  sendReport.mockRejectedValueOnce(new Error('No connection'));
  show(letter, { answerId: null }, { sendReport });
  await keyboard('1{Enter}');
  await click(button('Report a mistake'));
  await click(button('The sound is wrong'));
  await click(button('Send'));
  expect(screen.getByRole('alert')).toHaveTextContent('That didn’t work.');
  // It can have arrived, so what it says can't change any more.
  expect(button('The English has a mistake')).toBeDisabled();
  // Closing the dialog doesn't make it another report.
  await keyboard('{Escape}');
  await click(button('Report a mistake'));
  await click(button('Try again'));
  expect(screen.getByRole('dialog', { name: 'Thank you' })).toBeInTheDocument();
  const [first, second] = sendReport.mock.calls;
  expect(second).toEqual(first);
});

test.each<[Step, string]>([
  [{ type: 'tapHear', itemId: 'g-labas', tiles: ['labas', 'namas'] }, 'tap-hear'],
  [{ ...typing, heard: true } as Step, 'dictation'],
])('a report names the exercise as a saved answer does', async (step, exercise) => {
  const sendReport = vi.fn(async (_: Report) => true);
  show(step, { answerId: null }, { sendReport });
  if (step.type === 'tapHear') await click(button('labas'));
  else await userEvent.type(screen.getByLabelText('Your answer'), 'labas');
  await click(button('Check'));
  await click(button('Report a mistake'));
  await click(button('The Lithuanian has a mistake'));
  await click(button('Send'));
  expect(sendReport).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ exercise }));
});

test('only what can be wrong is offered', async () => {
  show(letter, { answerId: null }, { sound: { ...fakeSound(), canHear: () => false } });
  await keyboard('2{Enter}');
  await click(button('Report a mistake'));
  expect(button('The Lithuanian has a mistake')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'The sound is wrong' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'My answer should be right' })).toBeNull();
});

test('after too many reports they are asked to wait', async () => {
  show(letter, { answerId: null }, { sendReport: vi.fn(async () => false) });
  await keyboard('1{Enter}');
  await click(button('Report a mistake'));
  await click(button('The Lithuanian has a mistake'));
  await click(button('Send'));
  expect(screen.getByRole('alert')).toHaveTextContent('Please try again in an hour.');
});

test('after a report, another one about the same line can be sent', async () => {
  const sendReport = vi.fn(async (_: Report) => true);
  show(letter, { answerId: null }, { sendReport });
  await keyboard('1{Enter}');
  for (const problem of ['The Lithuanian has a mistake', 'The English has a mistake']) {
    await click(button('Report a mistake'));
    await click(button(problem));
    await click(button('Send'));
    await click(button('Go on'));
  }
  const [first, second] = sendReport.mock.calls.map(([report]) => report.id);
  expect(first).not.toBe(second);
});

test('without https there are no random ids, so nothing can be reported', async () => {
  vi.stubGlobal('crypto', {});
  show(letter, { answerId: null });
  await keyboard('1{Enter}');
  expect(screen.queryByRole('button', { name: 'Report a mistake' })).toBeNull();
  vi.unstubAllGlobals();
});

test('nothing can be reported in the placement test', async () => {
  show(letter);
  await keyboard('1{Enter}');
  expect(button('Continue')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Report a mistake' })).toBeNull();
});
