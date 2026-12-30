import { render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MainButton, Message, Screen } from '@/ui/Screen';

afterEach(() => vi.restoreAllMocks());

test.each([
  ['in view', 700, 'button', 'Not now'],
  ['further down', 900, 'heading', 'Keep your progress'],
])('with the main button %s, the page starts at the right place', (_, bottom, role, name) => {
  vi.stubGlobal('innerHeight', 768);
  vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, bottom - 54, 300, 54),
  );
  render(
    <Screen footer={<MainButton>Not now</MainButton>}>
      <Message mood="happy" label="A happy stork" title="Keep your progress">
        Sign in.
      </Message>
    </Screen>,
  );
  expect(screen.getByRole(role, { name })).toHaveFocus();
});
