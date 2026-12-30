import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

type Props = Omit<ComponentProps<'select'>, 'multiple' | 'size'>;

/** The device's own list to choose one from. It can have many choices, in groups. The class name is for its width. */
export function Select({ className, ...rest }: Props) {
  return (
    <span className={cn('relative block min-w-0', className)}>
      <select
        className="min-h-12.5 w-full appearance-none truncate rounded-2xl border-2 border-line bg-panel pr-10 pl-3.5 text-ink focus:border-baltic"
        {...rest}
      />
      <Icon
        name="down"
        size={20}
        weight={2.4}
        className="pointer-events-none absolute top-0 right-3 h-full text-muted"
      />
    </span>
  );
}
