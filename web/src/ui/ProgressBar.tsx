import { cn } from '@/lib/cn';

/** The `dark` one is for amber backgrounds. */
type Props = { value: number; max?: number; label: string; className?: string; variant?: 'default' | 'dark' };

export function ProgressBar({ value, max = 100, label, className, variant = 'default' }: Props) {
  const share = Math.min(100, Math.max(0, (100 * value) / max));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn(
        'h-4 overflow-hidden rounded-lg',
        variant === 'dark' ? 'bg-white/60' : 'bg-line',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-lg transition-[width] duration-300',
          variant === 'dark' ? 'bg-on-amber' : 'bg-amber shadow-[inset_0_4px_0_var(--color-amber-shine)]',
        )}
        style={{ width: `${share}%` }}
      />
    </div>
  );
}
