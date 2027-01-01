import { Slot } from 'radix-ui';
import { type ComponentProps, type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';
import { TapTick } from './TapTick';

/** Rows that belong together, under a small title. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h2 id={id} className="text-base font-semibold text-muted">
        {title}
      </h2>
      <div className="flex flex-col *:[[role=alert]]:pb-3 *:[[role=alert]]:text-left">{children}</div>
    </section>
  );
}

const look = 'flex min-h-16 w-full items-center gap-3.5 py-2 text-left leading-snug wrap-anywhere';

/** At the start of a row, raised like a button. Without a colour, it's for something to add. */
export function GroupIcon({ name, colour }: { name: IconName; colour?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-12 flex-none place-items-center rounded-2xl pb-1 shadow-[inset_0_-4px_0_rgb(0_0_0/.28)]',
        colour ? cn('text-white', colour) : 'bg-soft text-pick-text shadow-none',
      )}
    >
      <Icon name={name} size={24} />
    </span>
  );
}

type RowProps = ComponentProps<'div'> & {
  /** Gives the look to its only child instead, such as a link. */
  asChild?: boolean;
};

/** In a `Group`. What's at its end comes after the words. */
export function GroupRow({ asChild, className, ...rest }: RowProps) {
  const Tag = asChild ? Slot.Root : 'div';
  return <Tag className={cn(look, className)} {...rest} />;
}

export function GroupText({ title, detail }: { title: string; detail?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <b className="block text-lg">{title}</b>
      {detail && <span className="block text-muted">{detail}</span>}
    </span>
  );
}

/** At the end of a row that opens a page. */
export const GroupArrow = () => <Icon name="next" size={20} weight={2.6} className="flex-none text-muted" />;

/** A row that does something at once. */
export function GroupButton({ className, children, ...rest }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(look, 'relative text-lg font-bold disabled:text-muted', className)}
      {...rest}
    >
      {children}
      {!rest.disabled && <TapTick />}
    </button>
  );
}
