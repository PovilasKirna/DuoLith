import { useRef, useState } from 'react';
import type { ReleaseSummary } from '@/api/admin';
import { Button, Buttons } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Badge } from '../CourseLines';
import { dayOf } from '../words';

const FEW = 5;

type Props = {
  /** The newest first. */
  releases: ReleaseSummary[];
  live: number | undefined;
  isBusy: boolean;
  /** Null when this person can't, or when nobody can here. */
  goBack: ((number: number) => Promise<boolean>) | null;
};

/** Every version so far. An admin can make one of them live again. */
export function EarlierVersions({ releases, live, isBusy, goBack }: Props) {
  const [isAll, setAll] = useState(false);
  const [asked, setAsked] = useState<number | null>(null);
  const pressed = useRef<HTMLElement>(null);
  if (!releases.length) return null;
  const shown = isAll ? releases : releases.filter(({ number }, at) => at < FEW || number === live);
  return (
    <Card>
      <CardTitle>Earlier versions</CardTitle>
      <ul className="flex flex-col gap-3.5">
        {shown.map((release) => (
          <li key={release.number} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <div className="min-w-0 flex-[1_1_7rem] leading-snug wrap-anywhere">
              <b className="block">Version {release.number}</b>
              <span className="block text-sm text-muted">
                {dayOf(release.releasedAt)}, {whoMade(release)}
              </span>
              {release.note && <span className="block text-sm">{release.note}</span>}
            </div>
            {release.number === live ? (
              <Badge look="green" icon="check">
                Live
              </Badge>
            ) : (
              goBack && (
                <Button
                  variant="link"
                  size="sm"
                  disabled={isBusy}
                  aria-label={`Go back to it: version ${release.number}`}
                  onClick={({ currentTarget }) => {
                    pressed.current = currentTarget;
                    setAsked(release.number);
                  }}
                >
                  Go back to it
                </Button>
              )
            )}
          </li>
        ))}
      </ul>
      {shown.length < releases.length && (
        <Button variant="link" size="sm" onClick={() => setAll(true)}>
          Show all {releases.length}
        </Button>
      )}
      <Dialog open={asked !== null} onOpenChange={(isOpen) => !isOpen && setAsked(null)}>
        <DialogContent uninvited returnTo={pressed}>
          <DialogTitle>Go back to version {asked}?</DialogTitle>
          <DialogDescription>
            Learners get it the next time they open Gandrius. All changes since then stay here for the next
            version.
          </DialogDescription>
          <Buttons>
            <Button variant="secondary" onClick={() => setAsked(null)}>
              Cancel
            </Button>
            <Button
              disabled={isBusy}
              onClick={async () => {
                if (asked !== null && goBack) await goBack(asked);
                setAsked(null);
              }}
            >
              Go back
            </Button>
          </Buttons>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const whoMade = ({ by, isByServer }: ReleaseSummary) =>
  by ?? (isByServer ? 'a deployment' : 'someone who left');
