import { cn } from '@/lib/cn';

// Written out in full so that Tailwind finds them.
const hues = [
  '[--level:var(--color-level-1)]',
  '[--level:var(--color-level-2)]',
  '[--level:var(--color-level-3)]',
  '[--level:var(--color-level-4)]',
  '[--level:var(--color-level-5)]',
  '[--level:var(--color-level-6)]',
  '[--level:var(--color-level-7)]',
];

/**
 * Sets the colours of one level for everything inside: --level, a darker --level-edge, a --level-ink that can be read
 * on the page in light and dark, and a pale --level-tint with its --level-line.
 */
export const levelColour = (level: number) =>
  cn(
    hues[level - 1],
    '[--level-edge:color-mix(in_srgb,var(--level),black_28%)]',
    '[--level-ink:light-dark(color-mix(in_srgb,var(--level),black_12%),color-mix(in_srgb,var(--level)_45%,var(--ink)))]',
    '[--level-tint:color-mix(in_srgb,var(--level)_12%,var(--panel))]',
    '[--level-line:color-mix(in_srgb,var(--level)_30%,var(--panel))]',
  );
