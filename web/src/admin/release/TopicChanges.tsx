import { Link } from '@tanstack/react-router';
import type { ChangedTopic } from '@/api/admin';
import { Changes } from '../ChangedLine';
import { useCheck } from '../CheckData';
import { Badge } from '../CourseLines';
import { whatWaits } from '../topic/plan';

/** New topics, and those with another text. */
export function TopicChanges({ topics }: { topics: ChangedTopic[] }) {
  const { everyLine, topics: all } = useCheck();
  return (
    <ul className="flex flex-col empty:hidden">
      {topics.map(({ id, name, translation, state, changes }) => {
        const topic = all.find((one) => one.id === id);
        const why = state === 'waiting' && topic && whatWaits(topic, everyLine);
        return (
          <li key={id} className="flex items-center justify-between gap-5 border-b-2 border-line py-4">
            <div className="min-w-0 leading-snug wrap-anywhere">
              <p className="text-lg">
                <Link
                  to="/admin/course"
                  search={{ topic: id }}
                  lang="lt"
                  className="font-bold text-pick-text"
                >
                  {name}
                </Link>
              </p>
              {state === 'live' ? <Changes changes={changes} /> : <p>{translation}</p>}
              <p className="pt-1 text-sm text-muted">Topic{why && `: ${why}`}</p>
            </div>
            {state !== 'live' && <Badge look="blue">New</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
