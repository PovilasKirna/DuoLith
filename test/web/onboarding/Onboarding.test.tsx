import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Onboarding } from '@/onboarding/Onboarding';

const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const picked = (name: string | RegExp) => screen.getByRole('button', { name, pressed: true });

test('a new learner gives a reason and a goal, then starts at the beginning', async () => {
  const onDone = vi.fn();
  render(<Onboarding onBack={vi.fn()} onDone={onDone} />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await press('Travel');
  await press('Continue');
  await press(/Serious/);
  await press('Continue');
  expect(onDone).toHaveBeenCalledExactlyOnceWith({ reason: 'travel', dailyGoal: 30, start: 'beginning' });
});

test('answers are kept while going back and forth', async () => {
  const onBack = vi.fn();
  render(<Onboarding onBack={onBack} onDone={vi.fn()} />);
  await press('Work or study');
  await press('Continue');
  expect(picked(/Regular/)).toBeInTheDocument();
  await press(/Intense/);
  await press('Back');
  expect(picked('Work or study')).toBeInTheDocument();
  expect(onBack).not.toHaveBeenCalled();
  await press('Continue');
  expect(picked(/Intense/)).toBeInTheDocument();
  await press('Back');
  await press('Back');
  expect(onBack).toHaveBeenCalledOnce();
});

test.each([
  ['Start the test', 'placement'],
  ['Begin at level 1', 'beginning'],
])('someone who knows some Lithuanian can choose "%s"', async (choice, start) => {
  const onDone = vi.fn();
  render(<Onboarding knowsSome onBack={vi.fn()} onDone={onDone} />);
  await press('Family or partner');
  await press('Continue');
  await press('Continue');
  expect(screen.getByRole('heading', { name: 'Let’s find your level' })).toHaveFocus();
  expect(onDone).not.toHaveBeenCalled();
  await press(choice);
  expect(onDone).toHaveBeenCalledExactlyOnceWith({ reason: 'family', dailyGoal: 20, start });
});
