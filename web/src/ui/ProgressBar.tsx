import { cx } from '@/lib/cx';

type Props = { value: number; max?: number; label: string; className?: string };

export function ProgressBar({ value, max = 100, label, className }: Props) {
  const share = Math.min(100, Math.max(0, (100 * value) / max));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cx('h-4 overflow-hidden rounded-lg bg-line', className)}
    >
      <div
        className="h-full rounded-lg bg-amber shadow-[inset_0_4px_0_var(--color-amber-shine)] transition-[width] duration-300"
        style={{ width: `${share}%` }}
      />
    </div>
  );
}
