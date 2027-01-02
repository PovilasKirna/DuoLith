import { Link } from '@tanstack/react-router';
import type { AdminLine } from '@/api/admin';
import { useSound } from '@/app/services';
import { PlayButton } from '@/layout/Speaker';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { useCheck } from '../CheckData';
import { Badge } from '../CourseLines';
import { entriesOf } from '../entries';
import { useAdmin } from '../useAdmin';
import { voiceName } from '../words';

/** What learners hear for each line of a talk, as it was last saved. */
export function TalkSounds({ line, isUnsaved }: { line: AdminLine; isUnsaved: boolean }) {
  const { me } = useAdmin();
  const { said } = useCheck();
  const player = useSound();
  const canMake = me.rights.includes('make-recordings') && !isUnsaved && !line.isOut;
  const entries = entriesOf(line).filter(({ about }) => about === 'sound');
  return (
    <Card>
      <CardTitle>Sound</CardTitle>
      <p className="text-sm text-muted">
        Learners hear the talk once each line has a recording in the voice of that person.
      </p>
      <ul className="flex flex-col">
        {entries.map(({ id, lt, recording, inTalksBy }) => (
          <li
            key={id}
            className="flex items-center gap-3.5 border-b-2 border-line py-3 last:border-0 last:pb-0"
          >
            {recording && <PlayButton text={lt} play={() => player.playFile(recording.hash)} />}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 leading-snug wrap-anywhere">
              <b lang="lt">{lt}</b>
              {recording ? (
                <span className="text-sm text-muted">
                  {inTalksBy && voiceName(inTalksBy)}
                  {said.soundOf(recording.hash)?.isRight === false && ', sounds wrong'}
                </span>
              ) : (
                <Badge look="yellow" icon="mute">
                  No sound
                </Badge>
              )}
            </div>
            {canMake && (
              <Button asChild variant="link" size="sm" className="shrink-0">
                <Link to="/admin/check/sound/$lineId" params={{ lineId: id }}>
                  Open{' '}
                  <span className="sr-only">
                    the recordings of <span lang="lt">{lt}</span>
                  </span>
                </Link>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
