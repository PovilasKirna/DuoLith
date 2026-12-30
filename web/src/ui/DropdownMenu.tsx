import { DropdownMenu as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { ScrollArea } from './ScrollArea';

export const DropdownMenu = Radix.Root;
export const DropdownMenuTrigger = Radix.Trigger;

export function DropdownMenuContent({ className, children, ...rest }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <div>
        {/* Shows that the page behind waits until the menu is closed. */}
        <div aria-hidden="true" className="fixed inset-0 z-10 bg-black/50" />
        <Radix.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className={cn(
            'z-20 flex max-h-(--radix-dropdown-menu-content-available-height) w-[min(24rem,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border-2 border-line bg-panel text-ink shadow-xl',
            className,
          )}
          {...rest}
        >
          <ScrollArea>
            <div className="p-2">{children}</div>
          </ScrollArea>
        </Radix.Content>
      </div>
    </Radix.Portal>
  );
}

/** Mark the item for the page that is open with `aria-current`. */
export function DropdownMenuItem({ className, ...rest }: ComponentProps<typeof Radix.Item>) {
  return (
    <Radix.Item
      className={cn(
        'flex items-center gap-3 rounded-xl p-2.5 outline-offset-[-3px] data-highlighted:bg-soft aria-[current]:bg-sun aria-[current]:data-highlighted:bg-sun',
        className,
      )}
      {...rest}
    />
  );
}
