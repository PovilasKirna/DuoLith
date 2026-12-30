import { useId, useState } from 'react';
import type { AdminLine } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Input } from '@/ui/Input';

/** As many as the server takes. */
const MAX_LENGTH = 200;

type Props = {
  line: AdminLine;
  title: string;
  first?: string;
  onSave: (note: string) => void;
  onClose: () => void;
};

export function NoteDialog({ line, title, first = '', onSave, onClose }: Props) {
  const [note, setNote] = useState(first);
  const id = useId();
  const typed = note.trim();
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          <span lang="lt">{line.lt}</span>
        </DialogDescription>
        <form
          className="flex w-full flex-col gap-5 text-left"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed) onSave(typed);
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor={id} className="font-bold">
              Note
            </label>
            <Input
              id={id}
              autoFocus
              maxLength={MAX_LENGTH}
              placeholder="Such as: too fast"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <Button type="submit" disabled={!typed}>
            Save the note
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
