import { Link } from '@tanstack/react-router';
import type { CourseChange } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Changes } from '../ChangedLine';
import { useCheck } from '../CheckData';
import { Badge } from '../CourseLines';
import { hasSilence } from '../entries';
import { TalkShown } from '../TalkShown';
import { KINDS } from '../words';

type Props = {
  changes: CourseChange[];
  /** What can be done about each of them, or null when nothing can. */
  action: ((change: CourseChange) => { name: string; run: () => void } | null) | null;
  isBusy: boolean;
};

/** Lines that aren't as learners have them, with the old text next to the new one. */
export function ChangeList({ changes, action, isBusy }: Props) {
  return (
    <ul className="flex flex-col">
      {changes.map((change) => {
        const { line } = change;
        const does = action?.(change);
        return (
          <li
            key={line.id}
            className="flex flex-wrap items-center justify-end gap-x-5 gap-y-1 border-b-2 border-line py-4 last:border-0 last:pb-0"
          >
            <div className="min-w-0 flex-[1_1_15rem]">
              <Texts change={change} />
              <About change={change} />
            </div>
            <div className="flex items-center gap-x-4">
              <Badges change={change} />
              {does && (
                <Button
                  variant="link"
                  size="sm"
                  disabled={isBusy}
                  aria-label={`${does.name}: ${line.lt}`}
                  onClick={does.run}
                >
                  {does.name}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Texts({ change: { line, live, changes } }: { change: CourseChange }) {
  const old =
    line.change === 'taken-out' ? live : changes.find(({ field }) => field === 'lithuanian')?.before;
  // When there were some before, both lists show which one is gone.
  const right = changes.find(({ field, before }) => field === 'alternatives' && !before)?.after;
  const rest = changes.filter(({ field }) => field !== 'lithuanian' && !(field === 'alternatives' && right));
  return (
    <div className="flex flex-col gap-1 leading-snug wrap-anywhere">
      <p className="text-lg">
        {old && (
          <>
            <s className="text-muted">
              <span className="sr-only">Before: </span>
              <span lang="lt">{old}</span>
            </s>{' '}
          </>
        )}
        {line.change === 'taken-out' ? (
          <b>Taken out</b>
        ) : (
          <Link
            to="/admin/course/line/$lineId"
            params={{ lineId: line.id }}
            lang="lt"
            className="font-bold text-pick-text"
          >
            {line.lt}
          </Link>
        )}
        {right && (
          <>
            {' '}
            Also right: <b lang="lt">{right}</b>
          </>
        )}
      </p>
      {line.change === 'new' && <p>{line.en}</p>}
      {line.change === 'new' && line.talk && (
        <div className="max-w-xl py-2">
          <TalkShown {...line.talk} />
        </div>
      )}
      <Changes changes={rest} />
    </div>
  );
}

function About({ change: { line, by } }: { change: CourseChange }) {
  const { topics } = useCheck();
  const topic = topics.find(({ id }) => id === line.topicId);
  return (
    <p className="pt-1 text-sm text-muted">
      {KINDS[line.kind]}
      {topic && (
        <>
          {' '}
          in <span lang="lt">{topic.name}</span>
        </>
      )}
      {by && `, by ${by}`}
    </p>
  );
}

function Badges({ change: { line } }: { change: CourseChange }) {
  if (line.change === 'taken-out') return null;
  return (
    <span className="flex flex-wrap justify-end gap-2 empty:hidden">
      {line.change === 'new' && <Badge look="blue">New</Badge>}
      {line.problems.length > 0 && (
        <Badge look="red" icon="warning">
          Problem
        </Badge>
      )}
      {hasSilence(line) && (
        <Badge look="yellow" icon="mute">
          No sound
        </Badge>
      )}
    </span>
  );
}
