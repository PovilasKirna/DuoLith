import { Link, type LinkProps, linkOptions } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import { LoadingPage } from '@/pages/LoadingPage';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { ProgressBar } from '@/ui/ProgressBar';
import { AdminHeader } from '../AdminFrame';
import { useCheck } from '../CheckData';
import { isSilent } from '../entries';
import { placeOf } from '../problems';
import { useAdmin } from '../useAdmin';
import { goingIn, topicsGoingIn, useNews } from '../useNews';
import { dayOf } from '../words';
import { Lately } from './Lately';

const CHECK = linkOptions({ to: '/admin/check' });

type Task = {
  icon: IconName;
  look: string;
  title: string;
  detail: string;
  button: string;
  link: LinkProps;
  more?: ReactNode;
};

/** What needs a look, the most urgent first. */
export function StartPage() {
  const { me } = useAdmin();
  const { changes, answers, isFailed, read } = useNews();
  const wide = useIsWide();
  const tasks = useTasks();
  useTitle('Start');
  const isReading =
    (!changes && me.rights.includes('edit-course')) || (!answers && me.rights.includes('see-insights'));
  if (isReading && !isFailed) return <LoadingPage as="div" />;

  const canCheck = tasks.some(({ link }) => link === CHECK);
  return (
    <div className="flex flex-1 flex-col gap-6 px-5 pt-4 pb-10 lg:px-8 lg:pt-7.5">
      <AdminHeader title={wide ? 'Start' : 'Admin'} detail="What needs a look today." />
      {isFailed && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Problem>Not everything loaded.</Problem>
          <Button variant="link" size="sm" onClick={() => void read()}>
            Try again
          </Button>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-6 lg:flex-none lg:flex-row lg:items-start">
        <div className="min-w-0 lg:flex-[2.4]">
          {tasks.length ? <Tasks tasks={tasks} /> : !isFailed && <p>Nothing needs a look today.</p>}
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:min-w-72 lg:flex-1">
          {changes && <NextRelease />}
          {wide && me.rights.includes('see-history') && <Lately />}
        </div>
        {!wide && canCheck && (
          <Button asChild className="mt-auto">
            <Link {...CHECK}>Go on checking</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

function useTasks(): Task[] {
  const { lines, entries, topics, said } = useCheck();
  const { changes, answers } = useNews();
  const problems = changes?.problems ?? [];
  const wrong = answers?.toDecide.length ?? 0;
  const { me } = useAdmin();
  const held = me.rights.includes('edit-course') ? lines.filter(({ isHeld }) => isHeld).length : 0;
  // What learners have, or get next. The others can wait until someone has read them.
  const waiting = new Set(topics.flatMap(({ id, state }) => (state === 'waiting' ? id : [])));
  const silent = entries.filter(
    (entry) => isSilent(entry) && !entry.isHeld && !waiting.has(entry.topicId),
  ).length;
  const left = entries.filter((entry) => said.stateOf(entry).isLeft).length;
  const tasks: Task[] = [];
  const [first] = problems;
  if (first)
    tasks.push({
      ...{ icon: 'warning', look: 'bg-wrong text-wrong-ink' },
      title: `${counted(problems.length, 'problem')} ${problems.length === 1 ? 'stops' : 'stop'} the next release`,
      detail: problems.length === 1 ? 'It has to be solved first' : 'They have to be solved first',
      ...{ button: 'Fix it', link: placeOf(first, topics) },
    });
  if (wrong)
    tasks.push({
      ...{ icon: 'speech', look: 'bg-sun text-sun-ink' },
      title: `${counted(wrong, 'wrong answer')} to look at`,
      detail: 'Several people gave the same one, so it may be right',
      ...{ button: 'Look', link: linkOptions({ to: '/admin/answers' }) },
    });
  if (silent)
    tasks.push({
      ...{ icon: 'mute', look: 'bg-sun text-sun-ink' },
      title: `${counted(silent, 'line')} ${silent === 1 ? 'has' : 'have'} no sound yet`,
      detail: `Learners can read ${silent === 1 ? 'it' : 'them'}, but not hear ${silent === 1 ? 'it' : 'them'}`,
      ...{
        button: silent === 1 ? 'See it' : 'See them',
        link: linkOptions({ to: '/admin/check/list', search: { show: 'silent' } }),
      },
    });
  if (held)
    tasks.push({
      ...{ icon: 'clock', look: 'bg-soft text-muted' },
      title: `${counted(held, 'line')} ${held === 1 ? 'isn’t' : 'aren’t'} ready yet`,
      detail: `Learners get ${held === 1 ? 'it' : 'them'} once someone has checked the text and marked it as ready`,
      ...{
        button: held === 1 ? 'See it' : 'See them',
        link: linkOptions({ to: '/admin/course', search: { show: 'held' } }),
      },
    });
  if (left)
    tasks.push({
      ...{ icon: 'check', look: 'bg-pick text-pick-ink' },
      title: `${inFull(left)} of ${counted(entries.length, 'line')} left to check`,
      detail: 'Text and sound, one after the other',
      ...{ button: 'Go on', link: CHECK },
      more: (
        <ProgressBar
          value={entries.length - left}
          max={entries.length}
          label="Checked"
          className="mt-2 h-2.5"
        />
      ),
    });
  return tasks;
}

function Tasks({ tasks }: { tasks: Task[] }) {
  const wide = useIsWide();
  const row = 'flex items-center gap-4 border-b-2 border-line py-4.5 last:border-0';
  const list = (
    <ul>
      {tasks.map((task) =>
        wide ? (
          <li key={task.icon} className={row}>
            <About {...task} />
            <Button asChild variant="secondary" size="side" className="flex-none">
              <Link {...task.link} aria-label={`${task.button}: ${task.title}`}>
                {task.button}
              </Link>
            </Button>
          </li>
        ) : (
          <li key={task.icon} className="border-b-2 border-line last:border-0">
            <Link {...task.link} className={cn(row, 'border-0')}>
              <About {...task} />
              <Icon name="forward" size={20} className="text-muted" />
            </Link>
          </li>
        ),
      )}
    </ul>
  );
  return wide ? <Card className="py-0">{list}</Card> : list;
}

function About({ icon, look, title, detail, more }: Task) {
  return (
    <>
      <span className={cn('grid size-11 flex-none place-items-center rounded-xl', look)}>
        <Icon name={icon} size={22} weight={2.4} />
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <b className="block">{title}</b>
        <span className="block text-sm text-muted">{detail}</span>
        {more}
      </span>
    </>
  );
}

function NextRelease() {
  const { changes } = useNews();
  const wide = useIsWide();
  if (!changes) return null;
  const number = goingIn(changes).length + topicsGoingIn(changes).length;
  const since = changes.live
    ? ` since version ${changes.live.number}, which has been live since ${dayOf(changes.live.since)}`
    : '';
  return (
    <Card>
      <CardTitle>Next release</CardTitle>
      <p>
        {number ? counted(number, 'change') : 'No line has changed'}
        {since}.
      </p>
      <Button asChild variant={wide && number ? 'default' : 'secondary'}>
        <Link to="/admin/releases">{number ? 'See the changes' : 'See the versions'}</Link>
      </Button>
    </Card>
  );
}

/** Such as "One line" or "1,046 lines". */
const counted = (number: number, what: string) =>
  number === 1 ? `One ${what}` : `${inFull(number)} ${what}s`;
const inFull = (number: number) => number.toLocaleString('en-GB');
