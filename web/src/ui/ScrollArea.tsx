import { ScrollArea as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/**
 * Scrolls up and down when its content doesn't fit. Instead of the scrollbar of the system, it has a thin one that only
 * shows while someone scrolls. Limit its height, or put it in a flex column that is limited.
 */
export function ScrollArea({ className, children, ...rest }: ComponentProps<typeof Radix.Root>) {
  return (
    <Radix.Root
      type="scroll"
      className={cn('relative flex min-h-0 flex-col overflow-hidden', className)}
      {...rest}
    >
      {/* Radix lays its inner box out as a table, which lets long words make it wider than the area. */}
      <Radix.Viewport className="min-h-0 outline-offset-[-3px] [&>div]:block!">{children}</Radix.Viewport>
      <Radix.Scrollbar className="flex w-2 touch-none select-none p-px">
        <Radix.Thumb className="relative flex-1 rounded-full bg-muted/60" />
      </Radix.Scrollbar>
    </Radix.Root>
  );
}
