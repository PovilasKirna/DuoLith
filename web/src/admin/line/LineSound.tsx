import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { AdminLine } from '@/api/admin';
import { useSound } from '@/app/services';
import { PlayButton } from '@/layout/Speaker';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { useCheck } from '../CheckData';
import { Badge } from '../CourseLines';
import { NoteDialog } from '../NoteDialog';
import { WAYS } from '../order';
import { useAdmin } from '../useAdmin';
import { voiceName } from '../words';

/** What learners hear for a line, as it was last saved. */
export function LineSound({ line, isUnsaved }: { line: AdminLine; isUnsaved: boolean }) {
  const { me } = useAdmin();
  const { book, said } = useCheck();
  const player = useSound();
  const [isNoting, setNoting] = useState(false);
  const { recording } = line;
  const check = recording ? said.soundOf(recording.hash) : undefined;
  const isWrong = check?.isRight === false;
  return (
    <Card>
      <CardTitle>Sound</CardTitle>
      {recording ? (
        <div className="flex items-center gap-3.5">
          <PlayButton text={line.lt} play={() => player.playFile(recording.hash)} />
          <div className="min-w-0 leading-snug wrap-anywhere">
            <b className="block">
              {voiceName(recording.voice)}, {WAYS[recording.way].toLowerCase()}
            </b>
            <span className="text-sm text-muted">
              {isWrong
                ? `Sounds wrong${check.note ? `: ${check.note}` : ''}`
                : 'Changing the Lithuanian takes this recording away until there’s a new one.'}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <Badge look="yellow" icon="mute">
            No sound
          </Badge>
          <p className="text-sm text-muted">
            {line.newest
              ? 'There’s a new one. Learners hear it once someone has said in Check that it sounds right.'
              : 'It gets a recording once the text is right.'}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {recording && !isWrong && (
          <Button variant="secondary" size="side" onClick={() => setNoting(true)}>
            Sounds wrong
          </Button>
        )}
        {me.rights.includes('make-recordings') && !isUnsaved && !line.isOut && (
          <Button asChild variant="secondary" size="side">
            <Link to="/admin/check/sound/$lineId" params={{ lineId: line.id }}>
              New recording
            </Link>
          </Button>
        )}
      </div>
      {isNoting && (
        <NoteDialog
          line={line}
          title="What’s wrong with the sound?"
          onSave={(note) => {
            book.check(line, { sound: { isRight: false, note } }, recording);
            setNoting(false);
          }}
          onClose={() => setNoting(false)}
        />
      )}
    </Card>
  );
}
