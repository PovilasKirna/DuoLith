import { fakeCourse, renderWith } from '@test/helpers/fakes';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { judge } from '@/engine/judge';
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
    { itemId: 'l-suo', ok: false, repeat: false, attempt: { exercise: 'letter', given: 's' } },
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
    { itemId: 'l-suo', ok: true, repeat: true, attempt: { exercise: 'letter', given: 'š' } },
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

test('practice has no hearts', () => {
  start('practice');
  expect(screen.queryByText('hearts left')).toBeNull();
});
