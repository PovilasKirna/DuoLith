import { cx } from '@/lib/cx';

/** `dark` is for amber backgrounds. */
type Props = { value: number; max?: number; label: string; className?: string; tone?: 'amber' | 'dark' };

export function ProgressBar({ value, max = 100, label, className, tone = 'amber' }: Props) {
  const share = Math.min(100, Math.max(0, (100 * value) / max));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cx('h-4 overflow-hidden rounded-lg', tone === 'dark' ? 'bg-white/60' : 'bg-line', className)}
    >
      <div
        className={cx(
          'h-full rounded-lg transition-[width] duration-300',
          tone === 'dark' ? 'bg-on-amber' : 'bg-amber shadow-[inset_0_4px_0_var(--color-amber-shine)]',
        )}
        style={{ width: `${share}%` }}
      />
    </div>
  );
}
