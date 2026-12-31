import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import type { CourseChange, CourseChanges } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { useCheck } from '../CheckData';
import { Field } from '../Field';
import { useAdmin } from '../useAdmin';

const MAX_NOTE = 200;

type Props = {
  number: number;
  changes: CourseChanges;
  /** Only what goes out. */
  going: CourseChange[];
  isBusy: boolean;
  /** Kept by the page, because this goes away when the changes can't be loaded again. */
  note: string;
  setNote: (note: string) => void;
  release: (seen: string, note: string) => Promise<boolean>;
};

/** What stops the next version, and the button that makes it. */
export function ReleaseCard({ number, changes, going, isBusy, note, setNote, release }: Props) {
  const id = useId();
  const { me } = useAdmin();
  const { seen, isSame, editing } = changes;
  const silent = going.filter(({ line }) => line.change !== 'taken-out' && !line.recording).length;
  const mayRelease = me.rights.includes('release');
  return (
    <Card className="gap-4">
      <CardTitle>Release version {number}</CardTitle>
      <Problems problems={changes.problems} />
      {silent > 0 && (
        <p className="flex items-start gap-3 rounded-2xl bg-sun px-4 py-3 leading-snug text-sun-ink">
          <Icon name="mute" size={22} />
          {silent === 1 ? 'One line has no sound yet.' : `${silent} lines have no sound yet.`} You can still
          release.
        </p>
      )}
      {mayRelease ? (
        <>
          <Field id={`${id}-note`} label="What’s new, for the history">
            <Input
              id={`${id}-note`}
              autoComplete="off"
              maxLength={MAX_NOTE}
              value={note}
              onChange={({ target }) => setNote(target.value)}
            />
          </Field>
          <Button
            disabled={!seen || isSame || isBusy || editing === 'off'}
            onClick={async () => {
              if (seen && (await release(seen, note))) setNote('');
            }}
          >
            Release it
          </Button>
          <p className="text-sm text-muted">
            Learners get it the next time they open Gandrius. A lesson that has started stays as it is.
          </p>
        </>
      ) : (
        <p className="text-muted">Only an admin can release.</p>
      )}
    </Card>
  );
}

function Problems({ problems }: { problems: CourseChanges['problems'] }) {
  const { topics } = useCheck();
  const [first] = problems;
  if (!first) return null;
  // Not looked up in the lines, because someone can have added one since they were loaded.
  const isTopic = topics.some(({ id }) => id === first.id);
  const link = 'font-normal underline';
  const words = problems.length === 1 ? 'See it' : 'See the first one';
  return (
    <p className="flex items-start gap-3 rounded-2xl bg-wrong px-4 py-3 leading-snug font-semibold text-wrong-ink">
      <Icon name="warning" size={22} />
      <span>
        {problems.length === 1 ? 'One problem' : `${problems.length} problems`} first.{' '}
        {isTopic ? (
          <Link to="/admin/course" search={{ topic: first.id }} className={link}>
            {words}
          </Link>
        ) : (
          <Link to="/admin/course/line/$lineId" params={{ lineId: first.id }} className={link}>
            {words}
          </Link>
        )}
      </span>
    </p>
  );
}
