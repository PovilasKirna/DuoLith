import { fakeCourse, fakeProgress, renderWith } from '@test/helpers/fakes';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { judge } from '@/engine/judge';
import type { Session } from '@/engine/session';
import { LessonRun } from '@/player/LessonRun';
import type { Lesson } from '@/types';

const letters = (kind: Lesson['kind']): Lesson => ({
  id: 'letters',
  name: 'Letters',
  kind,
  itemIds: ['l-suo'],
  topicId: null,
  level: null,
});

function start(kind: Lesson['kind']) {
  const view = renderWith(
    <LessonRun
      lesson={letters(kind)}
      onQuit={vi.fn()}
      renderPhase={(session, goOn) => (
        <>
          <h1>{session.phase}</h1>
          <p>{session.result && `${session.result.mistakes} missed`}</p>
          <button type="button" onClick={goOn}>
            Go on
          </button>
        </>
      )}
    />,
    { judge, course: fakeCourse() },
  );
  return view.services;
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('a missed line comes back after the interlude, and both answers are saved', async () => {
  const { progress, sound } = start('new');
  await waitFor(() => expect(sound.say).toHaveBeenCalledTimes(1));
  await press('s');
  await press('Check');
  expect(progress.recordAnswer).toHaveBeenLastCalledWith(
    {
      itemId: 'l-suo',
      ok: false,
      repeat: false,
      attempt: { exercise: 'letter', given: 's' },
      lessonId: 'letters',
    },
    'new',
  );
  expect(screen.getByText('hearts left').parentElement).toHaveTextContent('4');
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'interlude' })).toBeInTheDocument();

  await press('Go on');
  expect(screen.getByText('One you missed')).toBeInTheDocument();
  // The same line was the last one said by itself, so this time the learner starts it.
  expect(await screen.findByText('Tap the speaker to listen')).toBeInTheDocument();
  expect(sound.say).toHaveBeenCalledTimes(1);

  await press('š');
  await press('Check');
  expect(progress.recordAnswer).toHaveBeenLastCalledWith(
    {
      itemId: 'l-suo',
      ok: true,
      repeat: true,
      attempt: { exercise: 'letter', given: 'š' },
      lessonId: 'letters',
    },
    'new',
  );
  expect(progress.recordAnswer).toHaveBeenCalledTimes(2);
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'finished' })).toBeInTheDocument();
  expect(screen.getByText('1 missed')).toBeInTheDocument();
});

test('Can’t listen now is saved, and the lesson goes on in writing', async () => {
  const { progress } = start('new');
  await press('Can’t listen now');
  expect(progress.pauseListening).toHaveBeenCalledOnce();
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'Choose the letter' })).toBeInTheDocument();
  expect(progress.recordAnswer).not.toHaveBeenCalled();
});

test('the session knows which lesson of the step it is', async () => {
  const onChange = vi.fn();
  const step = { ...letters('new'), parts: 3 };
  renderWith(<LessonRun lesson={step} hard onChange={onChange} onQuit={vi.fn()} renderPhase={() => null} />, {
    judge,
    course: fakeCourse(),
    progress: fakeProgress({ partsDone: { letters: 2 } }),
  });
  expect(onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({ play: { part: 3, parts: 3, isHard: true } }),
  );
});

test.each([
  [{}, 1],
  [{ goldAt: { letters: 1 } }, 0],
])('a hard lesson says once that gold is gone, unless the step has it: %j', async (before, times) => {
  renderWith(
    <LessonRun
      lesson={letters('review')}
      onQuit={vi.fn()}
      renderPhase={(_, goOn) => (
        <button type="button" onClick={goOn}>
          Go on
        </button>
      )}
    />,
    {
      judge,
      course: fakeCourse(),
      progress: fakeProgress(before),
    },
  );
  await press('s');
  await press('Check');
  expect(screen.queryAllByText(/^Gold is gone/)).toHaveLength(times);
  await press('Continue');
  if (screen.queryByRole('button', { name: 'Go on' })) await press('Go on');
  expect(screen.queryByText(/^Gold is gone/)).toBeNull();
});

test('the sound of every line in it is loaded first, also of older ones', () => {
  const course = fakeCourse();
  const topics = course.levels.flatMap((level) => level.topics);
  const lesson = topics[5]?.lessons.find(({ kind }) => kind === 'reminder') as Lesson;
  const older = topics[2]?.lessons[0]?.itemIds.slice(0, 2) ?? [];
  const { sound } = renderWith(<LessonRun lesson={lesson} onQuit={vi.fn()} renderPhase={() => null} />, {
    judge,
    course,
    progress: { ...fakeProgress(), dueItems: older },
  }).services;
  expect(older).toHaveLength(2);
  expect(sound.preload).toHaveBeenCalledExactlyOnceWith(expect.arrayContaining(older));
});

test('practice has no hearts', () => {
  start('practice');
  expect(screen.queryByText('hearts left')).toBeNull();
});

const cards: Lesson = { ...letters('practice'), itemIds: ['w-kate', 'w-suo'] };
const startCards = () => {
  const renderPhase = ({ phase, result }: Session, goOn: () => void) => (
    <button type="button" onClick={goOn}>
      {phase} {result?.mistakes}
    </button>
  );
  return renderWith(<LessonRun lesson={cards} way="onCards" onQuit={vi.fn()} renderPhase={renderPhase} />)
    .services;
};
const word = () => screen.getByRole('heading', { level: 1 });

test('a card shows its meaning when it’s turned, and one they didn’t know comes back', async () => {
  const { progress } = startCards();
  expect(word()).toHaveTextContent('katė');
  expect(screen.getByText('1 of 2')).toBeInTheDocument();
  expect(screen.queryByText('cat')).not.toBeInTheDocument();
  await press('Turn it over');
  expect(screen.getByText('cat')).toBeInTheDocument();
  await press('Not yet');

  const saved = (itemId: string, ok: boolean, repeat: boolean) => [
    { itemId, ok, repeat, attempt: { exercise: 'card', given: null }, lessonId: 'letters' },
    'practice',
  ];
  expect(progress.recordAnswer).toHaveBeenLastCalledWith(...saved('w-kate', false, false));
  // The next card is there at once, on its front.
  expect(word()).toHaveTextContent('šuo');
  expect(screen.getByText('2 of 3')).toBeInTheDocument();
  await press('Turn it over');
  await press('I knew it');
  expect(progress.recordAnswer).toHaveBeenLastCalledWith(...saved('w-suo', true, false));

  await press('interlude');
  expect(word()).toHaveTextContent('katė');
  await press('Turn it over');
  await press('I knew it');
  expect(progress.recordAnswer).toHaveBeenLastCalledWith(...saved('w-kate', true, true));
  expect(screen.getByRole('button', { name: 'finished 1' })).toBeInTheDocument();
});

test('a word stops when its card goes away', async () => {
  const { sound } = startCards();
  await press('Turn it over');
  expect(sound.stop).not.toHaveBeenCalled();
  await press('I knew it');
  expect(sound.stop).toHaveBeenCalledTimes(1);
});

test('cards work with the keyboard, and the focus stays on the card', async () => {
  const { progress } = startCards();
  expect(document.activeElement).toContainElement(word());
  await userEvent.keyboard('1');
  expect(progress.recordAnswer).not.toHaveBeenCalled();
  await userEvent.keyboard('{Enter}');
  expect(document.activeElement).toHaveTextContent('katėcat');
  // Pressed once too often, it doesn't answer for them.
  await userEvent.keyboard('{Enter}');
  expect(progress.recordAnswer).not.toHaveBeenCalled();
  await userEvent.keyboard('2');
  expect(progress.recordAnswer).toHaveBeenCalledOnce();
  expect(word()).toHaveTextContent('šuo');
  expect(document.activeElement).toContainElement(word());
});
