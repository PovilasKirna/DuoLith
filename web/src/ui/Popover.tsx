import { Popover as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const Popover = Radix.Root;
export const PopoverTrigger = Radix.Trigger;

export function PopoverContent({ className, ...rest }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content
        data-slot="popover"
        sideOffset={14}
        collisionPadding={{ top: 12, bottom: 12, left: 20, right: 20 }}
        className={cn(
          'z-20 flex max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-40px))] flex-col gap-3 rounded-3xl border-2 border-line bg-panel p-5 text-ink shadow-xl outline-none',
          className,
        )}
        {...rest}
      />
    </Radix.Portal>
  );
}
