import type { LineEvent, WrittenLine } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Changes } from '../ChangedLine';
import { whenWas } from '../words';
import { LEFT } from './written';

const WHAT: Record<LineEvent['kind'], string> = {
  added: 'added it',
  changed: 'changed it',
  'taken-out': 'took it out',
  'brought-back': 'brought it back',
};

/** Such as "Jonas changed it 3 minutes ago" or "Jonas changed it with Claude on 12 December". */
export function inWords({ by, isWithClaude, kind, at }: LineEvent) {
  const when = whenWas(at);
  return `${by ?? LEFT} ${WHAT[kind]}${isWithClaude ? ' with Claude' : ''} ${/^\d+ [A-Z]/.test(when) ? 'on ' : ''}${when}`;
}

type Props = {
  events: LineEvent[];
  isFixed: boolean;
  isBusy: boolean;
  onBringBack: (written: WrittenLine) => void;
  onClose: () => void;
};

/** Who changed this line, with the texts from before to go back to. */
export function LineHistory({ events, isFixed, isBusy, onBringBack, onClose }: Props) {
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent uninvited className="sm:max-w-[560px]">
        <DialogTitle>History of this line</DialogTitle>
        <DialogDescription>
          {events.length
            ? 'An older text comes back into the fields. It’s only saved when you press Save.'
            : 'Nobody has changed it in the panel yet.'}
        </DialogDescription>
        <ul className="w-full text-left">
          {events.map((event) => (
            <li key={event.at + event.kind} className="border-b-2 border-line py-3.5 last:border-0">
              <b className="block font-semibold">{inWords(event)}</b>
              <Changes changes={event.changes} />
              {event.before && event.changes.length > 0 && !isFixed && (
                <div className="-ml-2 flex">
                  <Button
                    variant="link"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => event.before && onBringBack(event.before)}
                  >
                    Use the text from before
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
