import { fakeSound } from '@test/helpers/fakes';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import { NumbersGuide } from '@/site/guides/NumbersGuide';
import { siteCourse } from '@/site/lines';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <NumbersGuide />
    </LinesProvider>,
  );
  return sound;
}

test('counting changes the ending of euras', async () => {
  open();
  const said = screen.getByRole('status');
  expect(said).toHaveTextContent('vienas euras');
  expect(screen.getByRole('button', { name: 'One less' })).toBeDisabled();

  await userEvent.click(screen.getByRole('button', { name: 'One more' }));
  expect(said).toHaveTextContent('du eurai');
  for (let i = 2; i < 10; i++) await userEvent.click(screen.getByRole('button', { name: 'One more' }));
  expect(said).toHaveTextContent('dešimt eurų');

  await userEvent.click(screen.getByRole('button', { name: 'One less' }));
  expect(said).toHaveTextContent('devyni eurai');
});

test('each rule has a sentence to listen to', async () => {
  const sound = open();
  expect(screen.getAllByRole('button', { name: /^Listen to/ })).toHaveLength(3);
  await userEvent.click(screen.getByRole('button', { name: 'Listen to Trys eurai.' }));
  expect(sound.say).toHaveBeenCalledWith('2d-trys-eurai');
});
