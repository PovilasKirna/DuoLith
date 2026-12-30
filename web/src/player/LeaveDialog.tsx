import type { ReactNode } from 'react';
import { useProgress } from '@/app/services';
import { Button, Buttons } from '@/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/ui/Dialog';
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
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <Stork mood="sad" size={118} />
        <DialogTitle>Leave now?</DialogTitle>
        <DialogDescription>You’ll lose the progress in this lesson.</DialogDescription>
        <Buttons>
          <DialogClose asChild>
            <Button>Keep learning</Button>
          </DialogClose>
          <Button variant="secondary" onClick={leave}>
            Leave
          </Button>
        </Buttons>
      </DialogContent>
    </Dialog>
  );
}
