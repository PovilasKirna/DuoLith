import { fakeSound } from '@test/helpers/fakes';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { LinesProvider } from '@/app/services';
import { AlphabetGuide } from '@/site/guides/AlphabetGuide';
import { siteCourse } from '@/site/lines';

function open() {
  const sound = fakeSound();
  render(
    <LinesProvider course={siteCourse} sound={sound}>
      <AlphabetGuide />
    </LinesProvider>,
  );
  return { sound };
}

test('it has every letter, in the order of a dictionary', () => {
  open();
  const letters = within(screen.getByRole('list', { name: 'The alphabet' })).getAllByRole('listitem');
  expect(letters).toHaveLength(32);
  expect(letters.slice(9, 16).map((letter) => letter.textContent)).toEqual([
    'F f',
    'G g',
    'H h',
    'I i',
    'Į į',
    'Y y',
    'J j',
  ]);
});

test('each sound is marked in a line to hear', async () => {
  const { sound } = open();
  const sounds = screen.getAllByRole('heading', { level: 3 });
  expect(sounds).toHaveLength(18);
  for (const heading of sounds) {
    const marked = heading.closest('li')?.querySelector('p[lang=lt] b');
    expect(marked?.textContent?.toLowerCase()).toBe(heading.textContent);
  }

  await userEvent.click(screen.getByRole('button', { name: 'Listen to jūra' }));
  expect(sound.say).toHaveBeenCalledWith('2w-jura');
});
