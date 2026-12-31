import { Link } from '@tanstack/react-router';
import { type ComponentProps, useId, useState } from 'react';
import type { CourseChange } from '@/api/admin';
import { Button } from '@/ui/Button';
import { useCheck } from '../CheckData';
import { ChangeList } from './ChangeList';

/** So many are quick to read. More are one row, until someone opens it. */
const FEW = 3;

/** The lines that wait, topic by topic. A topic with a hundred of them is one row. */
export function WaitingLines({ changes, ...list }: ComponentProps<typeof ChangeList>) {
  const { topics } = useCheck();
  const few = changes.filter(({ line }) => numberIn(changes, line.topicId) <= FEW);
  const ids = [...new Set(changes.map(({ line }) => line.topicId))];
  const many = ids.filter((id) => numberIn(changes, id) > FEW);
  // Someone can have made a topic after this page was loaded. Its lines still have to be here.
  const nameOf = (id: string) => topics.find((topic) => topic.id === id)?.name ?? 'A new topic';
  return (
    <>
      <ul className="flex flex-col empty:hidden">
        {many.map((id) => (
          <Topic
            key={id}
            {...{ id, name: nameOf(id) }}
            changes={changes.filter(({ line }) => line.topicId === id)}
            {...list}
          />
        ))}
      </ul>
      {few.length > 0 && <ChangeList changes={few} {...list} />}
    </>
  );
}

const numberIn = (changes: CourseChange[], topicId: string) =>
  changes.filter(({ line }) => line.topicId === topicId).length;

function Topic({
  id,
  name,
  changes,
  ...list
}: { id: string; name: string } & ComponentProps<typeof ChangeList>) {
  const lines = useId();
  const [isOpen, setOpen] = useState(false);
  return (
    <li className="border-b-2 border-line py-4 last:border-0 last:pb-0">
      <div className="flex items-center justify-between gap-5">
        <div className="min-w-0 leading-snug wrap-anywhere">
          <p className="text-lg">
            <Link to="/admin/course" search={{ topic: id }} lang="lt" className="font-bold text-pick-text">
              {name}
            </Link>
          </p>
          <p className="pt-1 text-sm text-muted">{changes.length} lines aren’t ready yet</p>
        </div>
        <Button
          variant="link"
          size="sm"
          aria-expanded={isOpen}
          aria-controls={lines}
          aria-label={`${isOpen ? 'Hide' : 'Show'} the lines of ${name}`}
          onClick={() => setOpen(!isOpen)}
        >
          {isOpen ? 'Hide' : 'Show'}
        </Button>
      </div>
      <div id={lines} className="lg:pl-5">
        {isOpen && <ChangeList changes={changes} {...list} />}
      </div>
    </li>
  );
}
