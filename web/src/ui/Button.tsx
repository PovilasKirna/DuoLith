import type { ComponentProps } from 'react';
import { cx } from '@/lib/cx';
import { TapTick } from './TapTick';

export type ButtonTone = 'go' | 'good' | 'bad' | 'sound' | 'dark' | 'plain';

const base =
  'relative flex min-h-[54px] w-full select-none items-center justify-center gap-2 rounded-2xl px-6 text-lg font-bold leading-tight';
const tones: Record<ButtonTone, string> = {
  go: 'key bg-amber text-on-amber [--key-edge:var(--color-amber-edge)]',
  good: 'key bg-meadow text-white [--key-edge:var(--color-meadow-edge)]',
  bad: 'key bg-brick text-white [--key-edge:var(--color-brick-edge)]',
  sound: 'key bg-baltic text-white [--key-edge:var(--color-baltic-edge)]',
  dark: 'key bg-[#26242b] text-white [--key-edge:#000]',
  plain: 'key border-2 border-line bg-panel text-ink [--key-depth:4px] [--key-edge:var(--color-edge)]',
};

/** Styles for links that look like buttons. */
export const buttonClass = (tone: ButtonTone = 'go', className?: string) => cx(base, tones[tone], className);

type Props = ComponentProps<'button'> & { tone?: ButtonTone };

export function Button({ tone = 'go', className, disabled, children, ...rest }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={disabled ? cx(base, 'bg-used text-muted', className) : buttonClass(tone, className)}
      {...rest}
    >
      {children}
      {!disabled && <TapTick />}
    </button>
  );
}
