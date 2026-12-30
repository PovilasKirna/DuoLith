import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { useProgress } from '@/app/services';
import { Button } from '@/ui/Button';
import { Stork } from '@/ui/Stork';

type Props = {
  onLeave: () => void;
  /** The button that opens it, and that gets the focus back when it closes. */
  children: ReactNode;
};

export function LeaveDialog({ onLeave, children }: Props) {
  const { leaveEarly } = useProgress();
  const leave = () => {
    leaveEarly();
    onLeave();
  };
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{children}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-3 overflow-y-auto rounded-3xl bg-panel p-6 pb-7 text-center text-ink">
          <Stork mood="sad" size={118} />
          <Dialog.Title className="text-[1.5625rem] font-bold leading-tight">Leave now?</Dialog.Title>
          <Dialog.Description className="text-[1.0625rem] leading-snug text-muted">
            You’ll lose the progress in this lesson.
          </Dialog.Description>
          <Dialog.Close asChild>
            <Button className="mt-3 shrink-0">Keep learning</Button>
          </Dialog.Close>
          <Button tone="plain" className="mt-1 shrink-0" onClick={leave}>
            Leave
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
