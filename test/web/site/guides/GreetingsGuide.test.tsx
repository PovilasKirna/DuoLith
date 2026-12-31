import { fakeSound } from '@test/helpers/fakes';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import { GreetingsGuide } from '@/site/guides/GreetingsGuide';
import { siteCourse } from '@/site/lines';

test('each greeting says when to use it, and can be heard', async () => {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <GreetingsGuide />
    </LinesProvider>,
  );

  const whens = screen.getAllByRole('heading', { level: 3 });
  expect(screen.getAllByRole('button', { name: /^Listen to/ })).toHaveLength(whens.length);
  expect(screen.getByText('Sveikas, drauge!', { selector: 'p' })).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Listen to Laba diena!' }));
  expect(sound.say).toHaveBeenCalledWith('p-labadiena');
});
