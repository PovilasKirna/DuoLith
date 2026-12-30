import { Dialog as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Icon } from './Icon';

export const Dialog = Radix.Root;
export const DialogTrigger = Radix.Trigger;
/** Closes the dialog around it when its child is pressed. */
export const DialogClose = Radix.Close;

/**
 * A sheet at the bottom on phones and a card in the middle elsewhere. Needs a DialogTitle, and a DialogDescription or
 * `aria-describedby={undefined}`.
 */
export function DialogContent({ className, children, ...rest }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Overlay className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
        <Radix.Content
          className={cn(
            'relative flex max-h-full w-full flex-col items-center gap-5 overflow-y-auto rounded-t-4xl bg-ground px-5 pt-8 pb-[max(28px,env(safe-area-inset-bottom))] text-center text-ink transition duration-200 motion-safe:starting:translate-y-6 starting:opacity-0 sm:max-w-[420px] sm:rounded-4xl',
            className,
          )}
          {...rest}
        >
          <Radix.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close" className="absolute top-3 right-3">
              <Icon name="x" weight={3} />
            </Button>
          </Radix.Close>
          {children}
        </Radix.Content>
      </Radix.Overlay>
    </Radix.Portal>
  );
}

export function DialogTitle({ className, ...rest }: ComponentProps<typeof Radix.Title>) {
  return <Radix.Title className={cn('px-8 text-2xl leading-tight font-extrabold', className)} {...rest} />;
}

export function DialogDescription({ className, ...rest }: ComponentProps<typeof Radix.Description>) {
  return <Radix.Description className={cn('text-lg leading-snug text-muted', className)} {...rest} />;
}
