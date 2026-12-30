import type { ReactNode } from 'react';
import { Button } from '@/ui/Button';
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
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <Stork mood="sad" size={118} />
        <DialogTitle>Leave now?</DialogTitle>
        <DialogDescription>You’ll lose the progress in this lesson.</DialogDescription>
        <DialogClose asChild>
          <Button>Keep learning</Button>
        </DialogClose>
        <Button variant="secondary" onClick={onLeave}>
          Leave
        </Button>
      </DialogContent>
    </Dialog>
  );
}
