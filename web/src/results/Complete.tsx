import type { ReactNode } from 'react';
import type { LessonReward } from '@/app/services';
import { cn } from '@/lib/cn';
import type { Lesson } from '@/types';
import { Bolt, Flame, Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { Confetti } from './Confetti';

type Props = {
  lesson: Lesson;
  /** Lithuanian name of the topic, or null for a practice. */
  topicName: string | null;
  reward: LessonReward;
  /** First answers that were right, out of all first answers. */
  right: number;
  total: number;
  /** Today's XP, this lesson included. */
  xpToday: number;
  dailyGoal: number;
  /** Pass it after a practice, which wins one back. */
  hearts?: number;
  onContinue: () => void;
};

const number = (value: number) => value.toLocaleString('en-GB');

export function Complete(props: Props) {
  const { lesson, topicName, reward, right, total, xpToday, dailyGoal, hearts, onContinue } = props;
  const left = dailyGoal - xpToday;
  return (
    <Screen
      className="bg-amber text-on-amber"
      footer={
        <MainButton variant="dark" aria-describedby="complete-praise complete-lesson" onClick={onContinue}>
          Continue
        </MainButton>
      }
    >
      <Confetti />
      <div className="flex flex-col items-center gap-5.5 text-center">
        <Spotlight large mood="happy" label="A happy stork" />
        <h1
          id="complete-praise"
          lang="lt"
          tabIndex={-1}
          className="outline-none font-extrabold text-4xl leading-[1.1]"
        >
          {reward.perfect ? 'Puiku!' : 'Šaunu!'}
        </h1>
        <p id="complete-lesson" className="text-balance text-lg leading-snug">
          <WhatYouFinished lesson={lesson} topicName={topicName} />
          {hearts !== undefined && (
            <span className="block">
              You have {hearts} {hearts === 1 ? 'heart' : 'hearts'}.
            </span>
          )}
        </p>
        <div className="w-full">
          <ProgressBar
            value={Math.min(xpToday, dailyGoal)}
            max={dailyGoal}
            label="Today’s goal"
            variant="dark"
          />
          <p className="mt-2 font-semibold">
            {left > 0 ? `${number(left)} XP to today’s goal` : 'Today’s goal reached'}
          </p>
        </div>
        <ul className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,5.25rem),1fr))] gap-2.5">
          <Stat icon={<Bolt size={30} />} value={`+${number(reward.xp)}`} label="XP" />
          <Stat
            icon={<Icon name="check" size={30} weight={3.4} className="text-meadow dark:text-right-ink" />}
            value={`${number(right)} of ${number(total)}`}
            label="right"
          />
          <Stat icon={<Flame size={30} />} value={number(reward.streak)} label="day streak" />
        </ul>
      </div>
    </Screen>
  );
}

function WhatYouFinished({ lesson, topicName }: Pick<Props, 'lesson' | 'topicName'>) {
  if (!topicName || lesson.kind === 'practice') return 'You finished your practice.';
  const topic = <span lang="lt">{topicName}</span>;
  if (lesson.kind === 'review') return <>You finished the review of {topic}.</>;
  return (
    <>
      You finished {topic}, {lesson.name.toLowerCase()}.
    </>
  );
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-1.5 rounded-3xl bg-panel px-1.5 py-4 text-ink">
      {icon}
      <b
        className={cn(
          'grid min-h-6 place-items-center text-center leading-none',
          value.length > 7 ? 'text-lg' : 'text-[clamp(1.125rem,6vw,1.5rem)]',
        )}
      >
        {value}
      </b>
      <span className="text-muted text-sm">{label}</span>
    </li>
  );
}
