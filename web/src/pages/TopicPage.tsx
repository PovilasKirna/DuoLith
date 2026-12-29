import { Link } from '@tanstack/react-router';
import { useCourse, useProgress } from '@/app/services';
import { splitDrill } from '@/engine/judge';
import { plain } from '@/engine/text';
import { currentLesson } from '@/layout/coursePath';
import { levelColour } from '@/layout/levelColour';
import { Speaker } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import { cx } from '@/lib/cx';
import type { Drill, Phrase, Topic } from '@/types';
import { buttonClass } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { groupTips, splitTip, type TipGroup } from './tipGroups';

/** Notes for one topic, made from its phrases and drills. */
export function TopicPage({ topic, level }: { topic: Topic; level: number }) {
  const course = useCourse();
  const { isDone } = useProgress();
  const items = [...new Set(topic.lessons.flat())].map((id) => course.item(id));
  const phrases = items.filter((item): item is Phrase => item.kind === 'phrase');
  const tips = groupTips(items.filter((item): item is Drill => item.kind === 'drill'));
  const lessons = course.lessonsOf(topic);
  const next = currentLesson(lessons, isDone);
  const review = lessons.at(-1);
  const lesson = next ?? review;
  useTitle(topic.translation);

  return (
    <div className={cx(levelColour(level), 'flex flex-1 flex-col')}>
      <header className="bg-(--level) text-white lg:mt-7 lg:rounded-[26px]">
        <div className="mx-auto flex max-w-[620px] flex-col gap-2 px-[20px] pt-5 pb-[22px]">
          <Link
            to="/learn/$level"
            params={{ level }}
            hash={topic.id}
            aria-label="Back to the lessons"
            className="-ml-2.5 grid size-11 place-items-center rounded-xl outline-white"
          >
            <Icon name="x" weight={3} />
          </Link>
          <h1 lang="lt" className="text-[1.94rem] leading-[1.15] font-extrabold wrap-break-word">
            {topic.name}
          </h1>
          <p className="text-lg">{topic.translation}</p>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col gap-7 px-[20px] pt-[26px] lg:px-0">
        {phrases.length > 0 && (
          <section className="flex flex-col items-start gap-3">
            <h2 className="mb-1 text-[1.3125rem] font-bold">Phrases</h2>
            {phrases.map((phrase) => (
              <PhraseCard key={phrase.id} phrase={phrase} />
            ))}
          </section>
        )}
        {tips.length > 0 && (
          <section className="flex flex-col gap-4">
            <div>
              <h2 className="text-[1.3125rem] font-bold">Grammar</h2>
              <p className="mt-1 text-[1.0625rem] leading-normal text-muted">{topic.grammar}</p>
            </div>
            {tips.map((group) => (
              <TipCard key={group.heading} group={group} />
            ))}
          </section>
        )}
      </div>

      {lesson && (
        <div className="sticky bottom-0 mx-auto mt-6 w-full max-w-[620px] bg-ground px-[20px] pt-3 pb-[max(24px,env(safe-area-inset-bottom))] [@media(max-height:419px)]:static lg:px-0">
          <Link to="/lesson/$lessonId" params={{ lessonId: lesson.id }} className={buttonClass()}>
            {next ? 'Start lesson' : 'Practise again'}
          </Link>
        </div>
      )}
    </div>
  );
}

function PhraseCard({ phrase }: { phrase: Phrase }) {
  return (
    <div className="flex max-w-full items-center gap-[12px] rounded-[20px] border-2 border-line bg-panel py-3 pr-[16px] pl-[12px] text-lg leading-[1.3]">
      <Speaker itemId={phrase.id} text={phrase.lt} />
      <div className="min-w-0 wrap-anywhere">
        <p lang="lt" className="font-semibold">
          {phrase.lt}
        </p>
        <p className="text-base text-muted">{phrase.en}</p>
      </div>
    </div>
  );
}

function TipCard({ group }: { group: TipGroup }) {
  return (
    <section className="flex flex-col gap-4 wrap-anywhere rounded-3xl bg-(--level-tint) px-[18px] py-[22px]">
      <h3 className="text-[1.3125rem] leading-tight font-bold">{group.heading}</h3>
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
            <p className="text-[1.0625rem] leading-normal wrap-anywhere">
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
