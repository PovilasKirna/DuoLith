import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Props = Omit<ComponentProps<'input'>, 'type' | 'title'> & {
  title: ReactNode;
  detail?: ReactNode;
  /** Something to press that doesn't choose it, such as a speaker. The round button is then at the other end. */
  before?: ReactNode;
};

/** One of a few choices under each other, of which one is always chosen. They need the same `name`. */
export function RadioCard({ title, detail, before, className, ...rest }: Props) {
  return (
    <div
      className={cn(
        'flex flex-none items-center gap-3.5 rounded-2xl border-2 px-3.5 py-2.5 text-left',
        // Its border is thicker with the focus, so that there's one outline and not two.
        'outline-pick-line -outline-offset-1 has-[input:focus-visible]:outline-3',
        rest.checked ? 'border-pick-line bg-pick text-pick-ink' : 'border-line bg-panel',
        className,
      )}
    >
      {before}
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
        <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
          <b className="block font-semibold">{title}</b>
          {detail && (
            <span className={cn('block text-sm', rest.checked ? 'text-pick-ink' : 'text-muted')}>
              {detail}
            </span>
          )}
        </span>
        <input
          type="radio"
          className={cn(
            'size-5.5 flex-none accent-baltic outline-none dark:accent-pick-line',
            !before && '-order-1',
          )}
          {...rest}
        />
      </label>
    </div>
  );
}
