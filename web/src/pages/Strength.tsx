import { STRONG } from '@/engine/progress';
import { cn } from '@/lib/cn';

/** Five bars, as many filled as the line is strong. They stay full from 16 days on. */
export function Strength({ value, size = 'small' }: { value: number; size?: 'small' | 'large' }) {
  const filled = Math.min(STRONG, value);
  const bar = size === 'large' ? 'h-[9px] w-[26px]' : 'h-[7px] w-5';
  return (
    <span role="img" aria-label={`Strength ${filled} of ${STRONG}`} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((step) => (
        <span key={step} className={cn('rounded', bar, step <= filled ? 'bg-amber' : 'bg-used')} />
      ))}
    </span>
  );
}
