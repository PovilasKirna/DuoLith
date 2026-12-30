import { Dialog as Radix } from 'radix-ui';
import { type ComponentProps, type RefObject, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Icon } from './Icon';
import { ScrollArea } from './ScrollArea';

/** Always modal: the page behind it is dimmed and can't be used. */
export const Dialog = (props: Omit<ComponentProps<typeof Radix.Root>, 'modal'>) => <Radix.Root {...props} />;
export const DialogTrigger = Radix.Trigger;
/** Closes the dialog around it when its child is pressed. */
export const DialogClose = Radix.Close;

type ContentProps = ComponentProps<typeof Radix.Content> & {
  /** For a dialog that opens by itself, without a DialogTrigger. */
  uninvited?: boolean;
  /** The button an uninvited one goes back to. A button that is switched off for a moment loses the focus by itself. */
  returnTo?: RefObject<HTMLElement | null>;
};

/**
 * A sheet at the bottom on phones and a card in the middle elsewhere. Needs a DialogTitle, and a DialogDescription or
 * `aria-describedby={undefined}`.
 */
export function DialogContent({ uninvited, returnTo, className, children, ...rest }: ContentProps) {
  const before = useRef<Element>(null);
  const focus: Pick<ContentProps, 'onOpenAutoFocus' | 'onCloseAutoFocus'> = {
    onOpenAutoFocus(event) {
      before.current = document.activeElement;
      // Nobody asked for it, so it shouldn't look as if its first button was chosen.
      event.preventDefault();
      (event.currentTarget as HTMLElement).focus();
    },
    onCloseAutoFocus(event) {
      // Back to where they were, or to the page when that's gone. Without a trigger, the focus would be lost.
      event.preventDefault();
      const current = returnTo?.current ?? before.current;
      const isThere = current instanceof HTMLElement && current !== document.body && current.isConnected;
      // Some pages have it on the page and some on its heading.
      const page = document.querySelector<HTMLElement>('main[tabindex], main h1[tabindex]');
      (isThere ? current : page)?.focus();
    },
  };
  return (
    <Radix.Portal>
      <Radix.Overlay className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
        <Radix.Content
          className={cn(
            'outline-none flex max-h-full w-full flex-col overflow-hidden rounded-t-4xl bg-ground text-center text-ink transition duration-200 motion-safe:starting:translate-y-6 starting:opacity-0 sm:max-w-[420px] sm:rounded-4xl',
            className,
          )}
          {...(uninvited && focus)}
          {...rest}
        >
          <ScrollArea>
            <div className="relative flex flex-col items-center gap-5 px-5 pt-8 pb-[max(28px,env(safe-area-inset-bottom))]">
              <Radix.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close" className="absolute top-3 right-3">
                  <Icon name="x" weight={3} />
                </Button>
              </Radix.Close>
              {children}
            </div>
          </ScrollArea>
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
