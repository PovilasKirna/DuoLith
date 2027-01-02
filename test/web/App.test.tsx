import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { App } from '@/App';

vi.mock('@/api/course', () => ({ loadCourse: () => Promise.reject(new Error('no connection')) }));
vi.mock('@/api/recordings', () => ({
  loadRecordings: async () => new Map(),
  loadVoiceRecordings: async () => new Map(),
}));

test('an app that could not start says so, and can be tried again', async () => {
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
});
