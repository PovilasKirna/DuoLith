import type { ReactNode } from 'react';
import { Button, Buttons } from '@/ui/Button';
import { DialogClose, DialogDescription, DialogTitle } from '@/ui/Dialog';

/** What a dialog says when someone with a role in the admin panel can't remove something. */
export function Stays({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{children}</DialogDescription>
      <Buttons>
        <DialogClose asChild>
          <Button>OK</Button>
        </DialogClose>
      </Buttons>
    </>
  );
}
