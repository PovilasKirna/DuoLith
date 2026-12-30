import { Dialog as Radix } from 'radix-ui';
import { type ReactElement, type ReactNode, useRef } from 'react';
import { Icon } from '@/ui/Icon';

type Props = {
  /** Opens it. Without one, `isOpen` says when it's open. */
  trigger?: ReactElement;
  isOpen?: boolean;
  onClose?: () => void;
  title: ReactNode;
  children: ReactNode;
};

/** A sheet at the bottom on phones and a card in the middle elsewhere. The title is the heading. */
export function Dialog({ trigger, isOpen, onClose, title, children }: Props) {
  const before = useRef<Element>(null);
  return (
    <Radix.Root {...(isOpen !== undefined && { open: isOpen })} onOpenChange={(open) => !open && onClose?.()}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-30 flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
          <Radix.Content
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              if (trigger) return;
              before.current = document.activeElement;
              // Nobody asked for it, so it shouldn't look as if its first button was chosen.
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            onCloseAutoFocus={(event) => {
              if (trigger) return;
              // Back to where they were, or to the page when that's gone. Without a trigger, the focus would be lost.
              event.preventDefault();
              const { current } = before;
              const isThere =
                current instanceof HTMLElement && current !== document.body && current.isConnected;
              // Some pages have it on the page and some on its heading.
              const page = document.querySelector<HTMLElement>('main[tabindex], main h1[tabindex]');
              (isThere ? current : page)?.focus();
            }}
            className="relative outline-none flex max-h-full w-full flex-col items-center gap-5 overflow-y-auto rounded-t-[26px] bg-ground px-[20px] pt-8 pb-[max(28px,env(safe-area-inset-bottom))] text-center text-ink transition duration-200 motion-safe:starting:translate-y-6 starting:opacity-0 sm:max-w-[420px] sm:rounded-[26px]"
          >
            <Radix.Close
              aria-label="Close"
              className="absolute top-3 right-3 grid size-11 place-items-center rounded-xl text-muted"
            >
              <Icon name="x" weight={3} />
            </Radix.Close>
            {title}
            {children}
          </Radix.Content>
        </Radix.Overlay>
      </Radix.Portal>
    </Radix.Root>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return <Radix.Title className="px-8 text-[1.7rem] leading-tight font-extrabold">{children}</Radix.Title>;
}

/** Closes the dialog around it when its child is pressed. */
export function DialogClose({ children }: { children: ReactElement }) {
  return <Radix.Close asChild>{children}</Radix.Close>;
}
