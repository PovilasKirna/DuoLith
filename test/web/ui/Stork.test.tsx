import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Stork } from '@/ui/Stork';

test('is decorative, or a picture when it has a name', () => {
  const { rerender } = render(<Stork />);
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  rerender(<Stork mood="sad" label="The stork, not impressed" />);
  expect(screen.getByRole('img', { name: 'The stork, not impressed' })).toBeInTheDocument();
});
