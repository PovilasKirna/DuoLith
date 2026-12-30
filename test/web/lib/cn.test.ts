import { expect, test } from 'vitest';
import { cn } from '@/lib/cn';

test('the last of two classes for the same thing wins', () => {
  expect(cn('rounded-3xl font-semibold', 'font-medium')).toBe('rounded-3xl font-medium');
  expect(cn('key [--key-depth:6px]', '[--key-depth:4px]')).toBe('key [--key-depth:4px]');
  expect(cn('relative', false, undefined, 'absolute')).toBe('absolute');
});

test('classes for different things stay', () => {
  expect(cn('text-lg text-on-amber', 'text-ink')).toBe('text-lg text-ink');
  expect(cn('min-h-16', 'short:min-h-14 tiny:min-h-12')).toBe('min-h-16 short:min-h-14 tiny:min-h-12');
  expect(cn('leading-tight', 'text-xl')).toBe('leading-tight text-xl');
});
