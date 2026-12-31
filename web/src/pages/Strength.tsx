import { cn } from '@/lib/cn';

/** Five bars, as many filled as the line is strong. */
export function Strength({ value, size = 'small' }: { value: number; size?: 'small' | 'large' }) {
  const bar = size === 'large' ? 'h-[9px] w-[26px]' : 'h-[7px] w-5';
  return (
    <span role="img" aria-label={`Strength ${value} of 5`} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((step) => (
        <span key={step} className={cn('rounded', bar, step <= value ? 'bg-amber' : 'bg-used')} />
      ))}
    </span>
  );
}
