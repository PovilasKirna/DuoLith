import { OTPInput } from 'input-otp';
import type { RefObject } from 'react';
import { cx } from '@/lib/cx';

const DIGITS = 6;
const RING = 'outline-3 outline-baltic outline-offset-2';
export const isWholeCode = (code: string) => code.length === DIGITS;

type Props = {
  ref: RefObject<HTMLInputElement | null>;
  label: string;
  describedBy?: string;
  isWrong: boolean;
  isBusy: boolean;
  value: string;
  onChange: (digits: string) => void;
};

/** A box for each digit. Underneath it's one field, so that pasting works and phones can offer the code. */
export function CodeInput({ ref, label, describedBy, isWrong, isBusy, value, onChange }: Props) {
  return (
    <OTPInput
      ref={ref}
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={isWrong}
      enterKeyHint="go"
      maxLength={DIGITS}
      readOnly={isBusy}
      value={value}
      // Pasting gets through, although the field can only be read.
      onChange={(typed) => isBusy || onChange(typed.replace(/\D/g, ''))}
      pasteTransformer={(pasted) => pasted.replace(/\D/g, '')}
      noScriptCSSFallback={null}
      render={({ slots }) => {
        // After a wrong code, so that the next digit replaces it.
        const isAllSelected = slots.every(({ isActive }) => isActive);
        return (
          <div aria-hidden className={cx('grid grid-cols-6 gap-2 rounded-[14px]', isAllSelected && RING)}>
            {slots.map(({ char, isActive, hasFakeCaret }, place) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a box is its place.
                key={place}
                className={cx(
                  'grid h-16 place-items-center rounded-[14px] border-3 bg-soft font-bold text-[1.75rem] text-ink',
                  isWrong ? 'border-brick' : 'border-line',
                  isActive && !isAllSelected && RING,
                )}
              >
                {char}
                {hasFakeCaret && (
                  <span className="h-8 w-0.5 animate-[caret_1.1s_steps(1)_infinite] rounded-full bg-ink motion-reduce:animate-none" />
                )}
              </span>
            ))}
          </div>
        );
      }}
    />
  );
}
