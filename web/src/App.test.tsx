import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from './App';

vi.mock('./audio/sound', () => ({
  createSound: vi.fn(),
  loadClips: () => Promise.reject(new Error('no connection')),
}));

test('an app that could not start says so, and can be tried again', async () => {
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
});
