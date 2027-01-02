import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

const looks = {
  usual: 'border-line',
  playing: 'border-pick-line bg-pick text-pick-ink',
  /** An empty place for a line. */
  missing: 'min-w-36 justify-center border-dashed border-muted text-muted',
  picked: 'border-dashed border-pick-line bg-pick text-pick-ink',
  right: 'border-meadow bg-right text-right-ink',
  wrong: 'border-brick bg-wrong text-wrong-ink',
};

export type Side = 'left' | 'right';

/** Whoever speaks first is on the left. Their name is only over the first thing that each of them says. */
export function placeIn(turns: { who: string }[], at: number): { side: Side; isFirst: boolean } {
  const who = turns[at]?.who;
  return {
    side: who === turns[0]?.who ? 'left' : 'right',
    isFirst: turns.findIndex((turn) => turn.who === who) === at,
  };
}

type Props = {
  /** Each of the two people has a side. */
  side: Side;
  look?: keyof typeof looks;
  /** For a line whose text is hidden. */
  label?: string;
  /** Plays the line. Without it, the line can't be heard. */
  onSay?: () => void;
  children: ReactNode;
};

/** What one of two people says. In a column, it goes to its own side. */
export function TalkBubble({ side, look = 'usual', label, onSay, children }: Props) {
  const className = cn(
    'flex min-h-12 max-w-[88%] items-center gap-2.5 rounded-2xl border-2 px-3.5 py-1.5 text-left text-lg leading-snug font-medium wrap-anywhere short:min-h-11 short:py-1 tiny:text-base',
    side === 'right' ? 'self-end rounded-br-md' : 'self-start rounded-bl-md',
    // Only where the look has no colour of its own.
    (look === 'usual' || look === 'missing') && (side === 'right' ? 'bg-soft' : 'bg-panel'),
    looks[look],
  );
  if (!onSay) return <p className={className}>{children}</p>;
  return (
    <button type="button" aria-label={label} onClick={onSay} className={className}>
      <Icon
        name="vol"
        size={22}
        weight={2.4}
        className={cn('shrink-0', look === 'usual' && 'text-pick-text')}
      />
      {children}
    </button>
  );
}

type TurnProps = {
  who: string;
  side: Side;
  isFirst: boolean;
  ref?: Ref<HTMLLIElement>;
  /** One bubble, or two when the one that was picked is wrong. */
  children: ReactNode;
};

/** One line in the list of a talk, with the name of whoever says it. */
export const TalkTurn = ({ who, side, isFirst, ref, children }: TurnProps) => (
  <li ref={ref} className="flex scroll-mb-3 flex-col gap-1">
    <span
      className={cn(
        'px-1.5 text-sm leading-none font-semibold text-muted',
        side === 'right' && 'self-end',
        !isFirst && 'sr-only',
      )}
    >
      {who}
    </span>
    {children}
  </li>
);
