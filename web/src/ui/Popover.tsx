import { Popover as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const Popover = Radix.Root;
export const PopoverTrigger = Radix.Trigger;

export function PopoverContent({ className, ...rest }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content
        sideOffset={14}
        collisionPadding={12}
        className={cn(
          'z-20 flex max-h-(--radix-popover-content-available-height) w-[min(20rem,calc(100vw-24px))] flex-col gap-3 rounded-3xl border-2 border-line bg-panel p-4 pb-5 text-ink shadow-xl outline-none',
          className,
        )}
        {...rest}
      />
    </Radix.Portal>
  );
}
