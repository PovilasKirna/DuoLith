import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useDeferredValue, useId, useState } from 'react';
import { type AdminLine, type AdminTopic, type FirstTries, readFirstTries } from '@/api/admin';
import { levelColour } from '@/layout/levelColour';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Select } from '@/ui/Select';
import { Toggle } from '@/ui/Toggle';
import { AdminHeader } from './AdminFrame';
import { useCheck } from './CheckData';
import { LinesTable } from './CourseLines';
import {
  COURSE_FILTERS,
  type CourseFilter,
  type CourseSearch,
  findLines,
  partsOf,
  readCourseSearch,
} from './courseSearch';
import { Field } from './Field';
import { useInsight } from './insights/useInsight';
import { MarkReady } from './topic/MarkReady';
import { isWaiting, whatWaits } from './topic/plan';

const AT_ONCE = 100;
const count = (lines: number) => (lines === 1 ? '1 line' : `${lines.toLocaleString('en-GB')} lines`);

/** The whole draft: a topic at a time, or what fits the words and the filter in all of them. */
export function CoursePage() {
  const { everyLine, topics } = useCheck();
  const search = readCourseSearch(useSearch({ strict: false }));
  const navigate = useNavigate();
  const wide = useIsWide();
  const tries = useInsight(readFirstTries);
  useTitle('Course');
  const topic = topics.find(({ id }) => id === search.topic) ?? topics[0];
  if (!topic)
    return (
      <div className="flex flex-1 flex-col gap-4.5 px-5 pt-4 pb-10 lg:px-8 lg:pt-7.5">
        <AdminHeader title="Course" detail="0 lines in 0 topics." />
        <p>The course has no topics yet.</p>
      </div>
    );

  const change = (changed: CourseSearch) =>
    void navigate({
      to: '/admin/course',
      search: readCourseSearch({ ...search, ...changed }),
      replace: true,
    });
  const isFinding = !!search.words || !!search.show;
  return (
    <div className="flex flex-1 flex-col gap-4.5 px-5 pt-4 pb-10 lg:gap-6 lg:px-8 lg:pt-7.5">
      <AdminHeader
        title="Course"
        detail={`${count(everyLine.filter(({ isOut }) => !isOut).length)} in ${topics.length} topics.`}
      >
        {wide && <Levels topics={topics} current={isFinding ? null : topic.level} />}
      </AdminHeader>
      <div className="flex gap-3 max-lg:flex-col lg:items-center">
        <div className="lg:flex-1">
          <Input
            type="search"
            aria-label="Find a line"
            placeholder={wide ? 'Find a line: Lithuanian, English or id' : 'Find a line'}
            value={search.words ?? ''}
            onChange={({ target }) => change({ words: target.value })}
          />
        </div>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Which lines to show</legend>
          <Toggle pressed={!search.show} onClick={() => change({ show: undefined })}>
            All
          </Toggle>
          {(Object.keys(COURSE_FILTERS) as CourseFilter[]).map((show) => (
            <Toggle key={show} pressed={search.show === show} onClick={() => change({ show })}>
              {COURSE_FILTERS[show]}
            </Toggle>
          ))}
        </fieldset>
      </div>
      {isFinding ? (
        <Found tries={tries} search={search} />
      ) : (
        <div className="flex gap-7 max-lg:flex-col max-lg:gap-5">
          {wide ? (
            <div className="flex w-62 flex-none flex-col gap-3">
              <TopicList topics={topics} current={topic} />
              <NewTopic after={topic} />
            </div>
          ) : (
            <>
              <PickTopic topics={topics} current={topic} />
              <NewTopic after={topic} />
            </>
          )}
          <TopicLines tries={tries} key={topic.id} topic={topic} lines={everyLine} />
        </div>
      )}
    </div>
  );
}

function Levels({ topics, current }: { topics: AdminTopic[]; current: number | null }) {
  const firsts = topics.filter(
    ({ level }, place) => topics.findIndex((topic) => topic.level === level) === place,
  );
  return (
    <nav aria-label="Levels" className="flex gap-1.5">
      {firsts.map(({ id, level }) => (
        <Link
          key={level}
          to="/admin/course"
          search={{ topic: id }}
          aria-label={`Level ${level}`}
          aria-current={level === current ? 'true' : undefined}
          className={cn(
            'grid size-11.5 place-items-center rounded-xl font-bold',
            levelColour(level),
            level === current ? 'bg-(--level) text-white' : 'bg-used text-muted',
          )}
        >
          {level}
        </Link>
      ))}
    </nav>
  );
}

type TopicsProps = { topics: AdminTopic[]; current: AdminTopic };

function TopicList({ topics, current }: TopicsProps) {
  return (
    <nav aria-label={`Topics of level ${current.level}`} className="flex flex-col gap-0.5">
      {topics
        .filter(({ level }) => level === current.level)
        .map((topic) => (
          <Link
            key={topic.id}
            to="/admin/course"
            search={{ topic: topic.id }}
            aria-current={topic.id === current.id ? 'true' : undefined}
            className={cn('rounded-xl px-3 py-2 leading-snug', topic.id === current.id && 'bg-soft')}
          >
            <span lang="lt" className={cn('block font-medium', topic.id === current.id && 'font-bold')}>
              {topic.name}
            </span>
            <span className="text-sm text-muted">{topic.translation}</span>
            {isWaiting(topic) && <span className="block text-sm font-semibold">Not ready yet</span>}
          </Link>
        ))}
    </nav>
  );
}

const NewTopic = ({ after }: { after: AdminTopic }) => (
  <Button asChild variant="secondary" size="side">
    <Link to="/admin/course/new-topic" search={{ topic: after.id }}>
      <Icon name="plus" size={20} weight={3} />
      New topic
    </Link>
  </Button>
);

function PickTopic({ topics, current }: TopicsProps) {
  const id = useId();
  const navigate = useNavigate();
  return (
    <Field id={id} label="Topic">
      <Select
        id={id}
        value={current.id}
        onChange={({ target }) =>
          void navigate({ to: '/admin/course', search: { topic: target.value }, replace: true })
        }
      >
        {[...new Set(topics.map(({ level }) => level))].map((number) => (
          <optgroup key={number} label={`Level ${number}`}>
            {topics
              .filter(({ level }) => level === number)
              .map(({ id, name }) => (
                <option key={id} value={id} lang="lt">
                  {name}
                </option>
              ))}
          </optgroup>
        ))}
      </Select>
    </Field>
  );
}

function TopicLines({
  topic,
  lines,
  tries,
}: {
  topic: AdminTopic;
  lines: AdminLine[];
  tries: FirstTries[] | null;
}) {
  const { topics } = useCheck();
  const parts = partsOf(topic, lines);
  /** Such as "6 lines, 1 from Raidės". */
  const detail = (own: AdminLine[]) => {
    const from = topics.flatMap(({ id, name }) => {
      const some = own.filter(({ topicId }) => topicId === id && id !== topic.id).length;
      return some ? `${some} from ${name}` : [];
    });
    return [count(own.length), ...from].join(', ');
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6">
      <div className="flex items-start justify-between gap-x-6 gap-y-4 max-lg:flex-col">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 lang="lt" className="text-2xl leading-tight font-bold">
            {topic.name}
          </h2>
          <p className="text-muted">
            {/[.?!…]$/.test(topic.translation) ? topic.translation : `${topic.translation}.`}
            {topic.grammar && ` Teaches: ${topic.grammar}.`}
          </p>
          <WhetherLive topic={topic} lines={lines} />
          {topic.problems.map((problem) => (
            <p key={problem} className="font-semibold text-wrong-ink">
              This stops the next release: {problem}.
            </p>
          ))}
        </div>
        <div className="flex flex-none flex-wrap gap-3">
          <Button asChild variant="secondary" size="side">
            <Link
              to="/admin/course/topic/$topicId"
              params={{ topicId: topic.id }}
              aria-label="Change the topic"
            >
              Change
            </Link>
          </Button>
          {topic.lessons.length > 0 && (
            <>
              <Button asChild variant="secondary" size="side">
                <Link to="/admin/course/add-many" search={{ topic: topic.id }}>
                  Add many
                </Link>
              </Button>
              <Button asChild size="side">
                <Link to="/admin/course/add" search={{ topic: topic.id }}>
                  <Icon name="plus" size={20} weight={3} />
                  Add a line
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
      <MarkReady topic={topic} lines={lines} />
      {parts.map((part) => (
        <LinesTable key={part.name} {...part} tries={tries} detail={detail(part.lines)} />
      ))}
      {!parts.length && <p>It has no lines yet.</p>}
    </div>
  );
}

function WhetherLive({ topic, lines }: { topic: AdminTopic; lines: AdminLine[] }) {
  if (topic.state === 'live') return null;
  const why = isWaiting(topic) && whatWaits(topic, lines);
  return (
    <p className="font-semibold">
      {why
        ? `Learners don’t have this topic yet: ${why}.`
        : 'This topic is new. Learners get it with the next release.'}
    </p>
  );
}

function Found({ search, tries }: { search: CourseSearch; tries: FirstTries[] | null }) {
  const { everyLine, topics, said } = useCheck();
  const [shown, setShown] = useState(AT_ONCE);
  // Typing stays quick, also while many lines are drawn again.
  const settled = useDeferredValue(search);
  const found = findLines(everyLine, settled, said);
  const first = new Set(found.slice(0, shown));
  const parts = topics
    .map(({ id, name }) => ({
      id,
      name,
      lines: found.filter((line) => line.topicId === id && first.has(line)),
    }))
    .filter(({ lines }) => lines.length);
  return (
    <div className="flex flex-col gap-6">
      <h2 className="sr-only">What was found</h2>
      <p role="status" className="font-semibold">
        {found.length ? count(found.length) : 'No line fits that.'}
      </p>
      {parts.map(({ id, ...part }) => (
        <LinesTable key={id} {...part} tries={tries} />
      ))}
      {found.length > shown && (
        <Button variant="secondary" size="fit" className="mx-auto" onClick={() => setShown(shown + AT_ONCE)}>
          Show more
        </Button>
      )}
    </div>
  );
}
