import type { ReactNode } from 'react';
import type { LessonReward, StepProgress } from '@/app/services';
import { kindName } from '@/layout/stepKind';
import { cn } from '@/lib/cn';
import type { Lesson, Play } from '@/types';
import { Bolt, Flame, Icon } from '@/ui/Icon';
import { ProgressBar } from '@/ui/ProgressBar';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { Confetti } from './Confetti';

type Props = {
  lesson: Lesson;
  /** Lithuanian name of the topic, or null for a practice. */
  topicName: string | null;
  /** Which lesson of the step it was, and null for a practice. */
  play: Play | null;
  /** The step, this lesson included. */
  step: StepProgress;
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

/** Golden only when the step has turned to gold. */
export function Complete(props: Props) {
  const { lesson, topicName, play, step, reward, right, total, xpToday, dailyGoal, hearts, onContinue } =
    props;
  const left = dailyGoal - xpToday;
  const isGolden = reward.turnedGold;
  return (
    <Screen
      className={isGolden ? 'bg-amber text-on-amber' : undefined}
      footer={
        <MainButton
          variant={isGolden ? 'dark' : 'secondary'}
          aria-describedby="complete-praise complete-lesson"
          onClick={onContinue}
        >
          Continue
        </MainButton>
      }
    >
      {(isGolden || reward.finishedStep) && <Confetti />}
      <div className="flex flex-col items-center gap-5.5 text-center">
        <Spotlight
          large
          mood="happy"
          label="A happy stork"
          className={isGolden ? 'bg-white/25' : undefined}
        />
        <h1
          id="complete-praise"
          lang="lt"
          tabIndex={-1}
          className="outline-none font-extrabold text-4xl leading-[1.1]"
        >
          {reward.perfect ? 'Puiku!' : 'Šaunu!'}
        </h1>
        <p id="complete-lesson" className="text-balance text-lg leading-snug">
          <WhatYouFinished lesson={lesson} topicName={topicName} play={play} step={step} reward={reward} />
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
            variant={isGolden ? 'dark' : 'success'}
          />
          <p className="mt-2 font-semibold">
            {left > 0 ? `${number(left)} XP to today’s goal` : 'Today’s goal reached'}
          </p>
        </div>
        <ul
          className={cn(
            'grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,5.25rem),1fr))] gap-2.5',
            isGolden ? '*:bg-panel' : '*:bg-soft',
          )}
        >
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

function WhatYouFinished({
  lesson,
  topicName,
  ...how
}: Pick<Props, 'lesson' | 'topicName' | 'play' | 'step' | 'reward'>) {
  if (!topicName || lesson.kind === 'practice') return 'You finished your practice.';
  return (
    <>
      <span className="block font-semibold">
        <span lang="lt">{topicName}</span> · {kindName[lesson.kind]}
      </span>
      {whatItDid(how)}
    </>
  );
}

function whatItDid({ play, step, reward }: Pick<Props, 'play' | 'step' | 'reward'>) {
  if (reward.turnedGold) return 'You turned this step to gold.';
  if (step.isGold) return 'You practised it again. It stays gold.';
  if (play?.isHard) return 'This step is done, and green. You can go for gold any time.';
  if (reward.finishedStep) return 'This step is done.';
  if (step.isDone || !play) return 'You practised it again.';
  return `Lesson ${play.part} of ${play.parts} is done.`;
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-1.5 rounded-3xl px-1.5 py-4 text-ink">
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
