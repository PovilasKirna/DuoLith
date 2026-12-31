import { Link } from '@tanstack/react-router';
import { type TopicNotes, useCourse, useProgress } from '@/app/services';
import { splitDrill } from '@/engine/judge';
import { PERSONS, stemOf, whenOf } from '@/engine/tables';
import { plain } from '@/engine/text';
import { currentLesson, findTopic, placeOf } from '@/layout/coursePath';
import { levelColour } from '@/layout/levelColour';
import { Speaker } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import type { Drill, Item, Table } from '@/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { SameLetters } from './SameLetters';
import { groupTips, splitTip, type TipGroup } from './tipGroups';

/** Notes for one topic, made from its phrases and drills. */
export function TopicPage({ topic, items }: TopicNotes) {
  const { stepProgress } = useProgress();
  const course = useCourse();
  const phrases = items.filter((item) => ['phrase', 'pair', 'number'].includes(item.kind));
  const drills = items.filter((item) => item.kind === 'drill');
  const tips = groupTips(drills);
  const sameLetters = drills.filter(({ syllables }) => syllables);
  const tables = items.filter((item) => item.kind === 'table');
  const next = currentLesson(topic.lessons, stepProgress);
  const lesson = next ?? topic.lessons.at(-1);
  const level = findTopic(course, topic.id)?.level;
  const place = level && placeOf(topic, level, stepProgress);
  useTitle(topic.translation);

  return (
    <div className={cn(levelColour(level?.number ?? 1), 'flex flex-1 flex-col')}>
      <header className="bg-(--level) text-white lg:mt-7 lg:rounded-4xl">
        <div className="mx-auto flex max-w-[620px] flex-col gap-2 px-[20px] pt-5 pb-[22px]">
          <Button asChild variant="ghost" size="icon" className="-ml-2.5 text-white outline-white">
            <Link
              to="/learn/$level"
              params={{ level: level?.number ?? 1 }}
              hash={topic.id}
              aria-label="Back to the lessons"
            >
              <Icon name="x" weight={3} />
            </Link>
          </Button>
          <h1 lang="lt" className="text-3xl leading-[1.15] font-extrabold wrap-break-word">
            {topic.name}
          </h1>
          <p className="text-lg">{topic.translation}</p>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col gap-7 px-[20px] pt-[26px] lg:px-0">
        {phrases.length > 0 && (
          <section className="flex flex-col items-start gap-3">
            <h2 className="mb-1 text-xl font-bold">Phrases</h2>
            {phrases.map((phrase) => (
              <PhraseCard key={phrase.id} phrase={phrase} />
            ))}
          </section>
        )}
        {tips.length + tables.length > 0 && (
          <section className="flex flex-col gap-4">
            <div>
              <h2 className="text-xl font-bold">Grammar</h2>
              <p className="mt-1 text-base leading-normal text-muted">{topic.grammar}</p>
            </div>
            {tips.map((group) => (
              <TipCard key={group.heading} group={group} />
            ))}
            {tables.map((table) => (
              <TableCard key={table.id} table={table} />
            ))}
            {sameLetters.length > 0 && <SameLetters drills={sameLetters} />}
          </section>
        )}
      </div>

      {lesson && place !== 'later' && (
        <div className="sticky bottom-0 mx-auto mt-6 w-full max-w-[620px] bg-ground px-[20px] pt-3 pb-[max(24px,env(safe-area-inset-bottom))] [@media(max-height:419px)]:static lg:px-0">
          <Button asChild>
            <Link to="/lesson/$lessonId" params={{ lessonId: lesson.id }}>
              {next ? 'Start lesson' : 'Practise again'}
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function PhraseCard({ phrase }: { phrase: Item }) {
  return (
    <Card
      asChild
      className="max-w-full flex-row items-center gap-3 bg-panel py-3 pr-4 pl-3 text-lg leading-[1.3]"
    >
      <div>
        <Speaker itemId={phrase.id} text={phrase.lt} />
        <div className="min-w-0 wrap-anywhere">
          <p lang="lt" className="font-semibold">
            {phrase.lt}
          </p>
          <p className="text-base text-muted">{phrase.en}</p>
        </div>
      </div>
    </Card>
  );
}

function TipCard({ group }: { group: TipGroup }) {
  return (
    <section className="flex flex-col gap-4 wrap-anywhere rounded-3xl bg-(--level-tint) px-[18px] py-[22px]">
      <h3 className="text-xl leading-tight font-bold">{group.heading}</h3>
      <ul className="flex flex-col gap-4">
        {group.drills.map((drill) => (
          <li
            key={drill.id}
            className="flex flex-col gap-2 border-(--level-line) not-first:border-t-2 not-first:pt-4"
          >
            <div className="flex items-center gap-[12px]">
              <Speaker itemId={drill.id} text={plain(drill.lt)} />
              <div className="min-w-0 wrap-anywhere text-lg leading-[1.3]">
                <p lang="lt" className="font-semibold">
                  <Line drill={drill} />
                </p>
                <p className="text-base text-muted">{drill.en}</p>
              </div>
            </div>
            <p className="text-base leading-normal wrap-anywhere">
              {splitTip(drill.tip, plain(drill.lt)).map(({ at, text, lithuanian }) => (
                <span key={at} lang={lithuanian ? 'lt' : undefined}>
                  {text}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TableCard({ table }: { table: Table }) {
  const stem = stemOf(table.forms);
  return (
    <section className="flex flex-col gap-4 wrap-anywhere rounded-3xl bg-(--level-tint) px-[18px] py-[22px]">
      <h3 className="text-xl leading-tight font-bold">
        <span lang="lt">{table.lt}</span>, {table.en}
      </h3>
      <div className="overflow-hidden rounded-2xl border-2 border-(--level-line)">
        <table className="w-full border-collapse text-left text-lg">
          <thead>
            <tr className="text-sm text-muted">
              <th scope="col" className="w-[30%] px-3 py-2">
                Who
              </th>
              <th scope="col" className="px-3 py-2">
                {whenOf(table)}
              </th>
            </tr>
          </thead>
          <tbody lang="lt" className="bg-panel">
            {table.forms.map((form, at) => (
              <tr key={PERSONS[at]} className="border-t-2 border-(--level-line)">
                <th scope="row" className="px-3 py-2.5 font-medium whitespace-nowrap">
                  {PERSONS[at]}
                </th>
                <td className="px-3 py-2.5 font-semibold">
                  {stem}
                  <span className="text-(--level-ink)">{form.slice(stem.length)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The line with the part the drill asks for underlined. */
function Line({ drill }: { drill: Drill }) {
  const { before, stem, answer, after } = splitDrill(drill);
  return (
    <>
      {before}
      {stem}
      <span className="text-(--level-ink) underline decoration-2 underline-offset-4">{answer}</span>
      {after}
    </>
  );
}
