import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { plain } from '@/engine/text';
import { cx } from '@/lib/cx';
import { buttonClass } from '@/ui/Button';
import { count } from './count';
import { GoalProgress } from './GoalDialog';
import { LevelMenu } from './LevelMenu';
import { levelColour } from './levelColour';
import { Stats } from './Stats';

/** The right-hand column on wide screens. */
export function SidePanel({ level }: { level: number }) {
  return (
    <aside
      aria-label="Your progress"
      className="sticky top-0 flex max-h-dvh w-[310px] flex-none flex-col gap-[18px] self-start overflow-y-auto py-7"
    >
      <div className="flex items-center justify-between">
        <Stats long />
      </div>
      <Card title="Today’s goal">
        <GoalProgress />
      </Card>
      <DueCard />
      <Card
        title="Levels"
        action={
          <LevelMenu
            level={level}
            trigger={
              <button type="button" className="-my-2.5 min-h-11 rounded-lg px-1 font-semibold text-pick-text">
                See names
              </button>
            }
          />
        }
      >
        <LevelGrid level={level} />
      </Card>
    </aside>
  );
}

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-none flex-col gap-3.5 rounded-[22px] border-2 border-line p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[1.1875rem] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function DueCard() {
  const course = useCourse();
  const { dueItems } = useProgress();
  const due = dueItems.map((id) => course.item(id));
  const words = due.filter((item) => item.kind === 'word');
  // Lines are too long to list, so only words are named.
  const named = words.slice(0, 3);
  const noun = words.length === due.length ? 'word' : 'line';
  const others = due.length - named.length;
  if (!due.length)
    return (
      <Card title="Words to review">
        <p className="leading-normal text-muted">
          Nothing is due right now. What you learn comes back here just before you’d forget it.
        </p>
      </Card>
    );
  return (
    <Card title="Words to review">
      <p className="leading-normal text-muted">
        <span lang="lt">{named.map((word) => plain(word.lt)).join(', ')}</span>
        {named.length > 0 && others > 0 && ' and '}
        {others > 0 && (named.length ? `${others} more` : count(others, noun))}
      </p>
      <Link to="/practice/$kind" params={{ kind: 'review' }} className={buttonClass('plain')}>
        Practise {count(due.length, noun)}
      </Link>
    </Card>
  );
}

function LevelGrid({ level: shown }: { level: number }) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {useCourse().levels.map(({ number, name }) => (
        <Link
          key={number}
          to="/learn/$level"
          params={{ level: number }}
          aria-label={`Level ${number}: ${name}`}
          aria-current={number === shown ? 'page' : undefined}
          title={name}
          className={cx(
            levelColour(number),
            'grid h-[46px] place-items-center rounded-[11px] text-[1.0625rem] font-bold',
            number === shown ? 'bg-(--level) text-white' : 'bg-used text-muted',
          )}
        >
          {number}
        </Link>
      ))}
    </div>
  );
}
