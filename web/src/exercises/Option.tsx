import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { Verdict } from '@/types';
import { Choice, type ChoiceState } from '@/ui/Choice';
import { Icon } from '@/ui/Icon';
import { keyFor } from './keys';
import { Reaction } from './Reaction';

/** How an option looks before and after the answer is checked. */
export function optionState(picked: boolean, correct: boolean, verdict: Verdict | null): ChoiceState {
  if (!verdict) return picked ? 'picked' : 'open';
  if (correct) return 'right';
  return picked ? 'wrong' : 'open';
}

export function KeyBadge({ index, className }: { index: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'hidden size-8 place-items-center rounded-lg border-2 border-current/25 text-sm font-semibold leading-none md:pointer-fine:grid',
        className,
      )}
    >
      {keyFor(index)}
    </span>
  );
}

type Props = {
  index: number;
  state: ChoiceState;
  picked: boolean;
  disabled: boolean;
  /** Stays focusable but does nothing, so that keyboard focus isn't lost halfway through. */
  spent?: boolean;
  onPick: () => void;
  lang?: 'lt' | 'en';
  className?: string;
  /** Where the number key is. Null when it has none. */
  badge?: string | null;
  /** Where the mark is. A low, wide tile has it at the end of the line, where the number was. */
  mark?: string;
  children: ReactNode;
};

/** An answer tile with its number key, and a mark once the answer is known. */
export function Option({
  index,
  state,
  picked,
  disabled,
  spent,
  onPick,
  lang,
  className,
  badge,
  mark,
  children,
}: Props) {
  const reaction = picked && state === 'right' ? 'right' : state === 'wrong' ? 'wrong' : 'none';
  return (
    <Reaction kind={reaction} className="grid min-w-0">
      <Choice
        state={state}
        aria-pressed={picked}
        disabled={disabled}
        aria-disabled={spent || undefined}
        onClick={onPick}
        className={cn('relative min-w-0', className)}
      >
        <span lang={lang} className="contents">
          {children}
        </span>
        {state === 'right' || state === 'wrong' ? (
          <span
            className={cn(
              'absolute grid size-8 place-items-center',
              mark ?? 'top-1 right-1 md:top-1.5 md:right-1.5',
            )}
          >
            <Icon name={state === 'right' ? 'check' : 'x'} size={20} weight={3.4} />
            <span className="sr-only">{state === 'right' ? ', right' : ', wrong'}</span>
          </span>
        ) : (
          badge !== null && <KeyBadge index={index} className={cn('absolute', badge ?? 'right-3 bottom-3')} />
        )}
      </Choice>
    </Reaction>
  );
}
