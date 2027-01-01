import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { useCourse } from '@/app/services';
import site from '@/content/site.json';
import { splitDrill } from '@/engine/judge';
import { plain } from '@/engine/text';
import { Speaker } from '@/exercises/Speaker';
import { useSpeech } from '@/exercises/speech';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import type { Drill } from '@/types';
import { Button, Buttons } from '@/ui/Button';
import { GuideCards, Heading, SiteFooter, SiteHeader, wide } from './SiteParts';
import { Field, House, Sky } from './Sky';
import { TryOne } from './TryOne';

/** What visitors see first. Its links load the app, which they don't have yet. */
export function FrontPage() {
  return (
    <MotionConfig reducedMotion="user">
      <SiteHeader />
      <main>
        {/* The hill of the small house goes on past the edge and below the field. The sky starts 15rem higher. */}
        <div className="relative isolate [clip-path:inset(-15rem_0_0)]">
          <Sky />
          {/* Between the buttons and the exercise, where a wide window has room. */}
          <House className="absolute bottom-33 left-[calc(50%-7.75rem)] -z-10 w-43 max-xl:hidden" />
          <div
            className={cn(
              wide,
              'flex flex-wrap items-center justify-between gap-x-12 gap-y-7 pt-3 pb-14 md:pt-7 md:pb-26',
            )}
          >
            <div className="max-w-[540px] min-w-0 flex-[1_1_300px]">
              <h1
                tabIndex={-1}
                className="outline-none text-[clamp(2.25rem,5.4vw,4rem)] leading-[1.06] font-extrabold text-balance wrap-anywhere"
              >
                Learn Lithuanian with a stork who tells you why.
              </h1>
              <p className="mt-4.5 text-xl font-bold">No account needed.</p>
              <p className="mt-1 text-lg">
                Free, on a phone or a computer. Your first lesson takes a few minutes.
              </p>
              <Buttons className="mt-6.5 max-w-100">
                <Button asChild variant="secondary">
                  <a href="/welcome?knows=some">I know some already</a>
                </Button>
                <Button asChild>
                  <a href="/welcome">Start from zero</a>
                </Button>
              </Buttons>
            </div>
            <TryOne itemId="d-cukraus" />
          </div>
          <Field />
        </div>
        <Levels />
        <HowItWorks />
        <section aria-labelledby="guides" className={cn(wide, 'pt-13 md:pt-20')}>
          <Heading id="guides">Free guides to look things up</Heading>
          <GuideCards />
        </section>
      </main>
      <SiteFooter />
    </MotionConfig>
  );
}

function Levels() {
  return (
    <section aria-labelledby="levels" className={cn(wide, 'flex flex-wrap gap-x-16 gap-y-7 pt-12 md:pt-20')}>
      <div className="min-w-0 flex-[1_1_280px]">
        <Heading id="levels">Seven levels, from the first letters</Heading>
        <p className="mt-3.5 max-w-[34ch] text-lg text-muted">
          {site.topics} topics with {site.words} words and {site.phrases} phrases. Start at the first one, or
          answer a few questions and start where you belong.
        </p>
      </div>
      <ol className="min-w-0 flex-[999_1_min(100%,460px)]">
        {site.levels.map(({ number, name }) => (
          <li
            key={number}
            className="flex items-center gap-4 py-3 text-lg leading-tight font-semibold not-first:border-t-2 not-first:border-line"
          >
            <span
              className={cn(
                levelColour(number),
                'grid size-11 flex-none place-items-center rounded-xl bg-(--level) text-xl text-white',
              )}
            >
              {number}
            </span>
            <span className="min-w-0 wrap-anywhere">{name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function HowItWorks() {
  const course = useCourse();
  const speech = useSpeech();
  const { stem, before, answer, after } = splitDrill(course.item('d-pienu') as Drill);
  return (
    <section
      aria-label="How it works"
      className={cn(
        wide,
        'grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-10 pt-12 md:pt-20',
      )}
    >
      <Reason
        title="Hear every line"
        text={`There are ${site.voices} voices in the lessons. Slow them down as often as you like.`}
      >
        <Speaker itemId="g-labas" speech={speech} size="medium" />
        <Speaker itemId="g-labas" speech={speech} size="medium" slow />
        <b lang="lt" className="text-2xl">
          {plain(course.item('g-labas').lt)}
        </b>
      </Reason>
      <Reason
        title="Know why it changed"
        text="Lithuanian words change their endings. Miss one, and you see the rule straight away."
      >
        <p lang="lt" className="text-2xl font-semibold">
          {before}
          {stem}
          <span className="border-b-4 border-baltic text-pick-text">{answer}</span>
          {after}
        </p>
      </Reason>
      <Reason
        title="It comes back in time"
        text="Each word returns just before you’d forget it, and waits longer every time you know it."
      >
        <ol className="flex flex-1 gap-1.5" aria-label="Days until a word comes back">
          {[1, 2, 4, 8, 16].map((days, i) => (
            <li
              key={days}
              className={cn(
                'grid h-11.5 min-w-0 flex-1 place-items-center rounded-xl font-bold',
                i < 2 ? 'bg-meadow text-white' : 'bg-right text-right-ink',
              )}
            >
              {days}
            </li>
          ))}
        </ol>
        <span aria-hidden="true" className="text-muted">
          days
        </span>
      </Reason>
    </section>
  );
}

function Reason({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex min-h-18 flex-wrap items-center gap-3">{children}</div>
      <h2 className="text-xl leading-tight font-bold">{title}</h2>
      <p className="text-muted">{text}</p>
    </div>
  );
}
