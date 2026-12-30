import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { plain } from '@/engine/text';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Card, CardHeader, CardTitle } from '@/ui/Card';
import { ScrollArea } from '@/ui/ScrollArea';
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
      className="sticky top-0 flex max-h-dvh w-[310px] flex-none flex-col self-start"
    >
      <ScrollArea>
        <div className="flex flex-col gap-[18px] py-7">
          <div className="flex items-center justify-between">
            <Stats long />
          </div>
          <Panel title="Today’s goal">
            <GoalProgress />
          </Panel>
          <DueCard />
          <Panel
            title="Levels"
            action={
              <LevelMenu
                level={level}
                trigger={
                  <Button variant="link" size="sm" className="-my-2.5 px-1">
                    See names
                  </Button>
                }
              />
            }
          >
            <LevelGrid level={level} />
          </Panel>
        </div>
      </ScrollArea>
    </aside>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      {children}
    </Card>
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
      <Panel title="Words to review">
        <p className="leading-normal text-muted">
          Nothing is due right now. What you learn comes back here just before you’d forget it.
        </p>
      </Panel>
    );
  return (
    <Panel title="Words to review">
      <p className="leading-normal text-muted">
        <span lang="lt">{named.map((word) => plain(word.lt)).join(', ')}</span>
        {named.length > 0 && others > 0 && ' and '}
        {others > 0 && (named.length ? `${others} more` : count(others, noun))}
      </p>
      <Button asChild variant="secondary">
        <Link to="/practice/$kind" params={{ kind: 'review' }}>
          Practise {count(due.length, noun)}
        </Link>
      </Button>
    </Panel>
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
          className={cn(
            levelColour(number),
            'grid h-[46px] place-items-center rounded-xl text-base font-bold',
            number === shown ? 'bg-(--level) text-white' : 'bg-used text-muted',
          )}
        >
          {number}
        </Link>
      ))}
    </div>
  );
}
