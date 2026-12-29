import { Activity, useEffect, useState } from 'react';
import { type LessonResult, type LessonReward, useCourse, useProgress, useSound } from '@/app/services';
import { dayOf } from '@/engine/progress';
import { progressShare, type Session, stepsToRepeat } from '@/engine/session';
import { findTopic } from '@/layout/coursePath';
import { practiceLesson } from '@/pages/practiceKinds';
import { Complete } from '@/results/Complete';
import { Missed } from '@/results/Missed';
import { OutOfHearts } from '@/results/OutOfHearts';
import { lastSevenDays, Streak } from '@/results/Streak';
import type { Lesson } from '@/types';
import { LessonRun } from './LessonRun';
import { TopBar } from './TopBar';

type Props = {
  lesson: Lesson;
  /** Phrases are typed as heard. */
  byEar?: boolean;
  /** Left before the end. */
  onLeave: () => void;
  onDone: () => void;
};

/** A lesson with everything around it: the second round, winning a heart back, and the results. */
export function LessonFlow({ lesson, byEar, onLeave, onDone }: Props) {
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const [forHeart, setForHeart] = useState<Lesson | null>(null);
  const backToLesson = () => setForHeart(null);

  const renderPhase = (session: Session, goOn: () => void) => {
    if (session.phase === 'interlude')
      return (
        <Missed
          count={stepsToRepeat(session)}
          header={
            <TopBar
              progress={progressShare(session)}
              hearts={lesson.kind === 'practice' ? null : session.hearts}
              run={0}
              onQuit={onLeave}
            />
          }
          onContinue={goOn}
        />
      );
    if (session.phase === 'outOfHearts')
      return (
        <OutOfHearts
          nextHeartAt={store.progress.nextHeartAt}
          onPractise={() => setForHeart(practiceLesson('hearts', { course, sound, store }))}
          onLeave={onLeave}
        />
      );
    return session.result && <Results lesson={lesson} result={session.result} onDone={onDone} />;
  };

  return (
    <>
      {/* The lesson keeps its place while a practice for a heart is on screen, and goes on when it comes back. */}
      <Activity mode={forHeart ? 'hidden' : 'visible'}>
        <LessonRun lesson={lesson} byEar={byEar} onQuit={onLeave} renderPhase={renderPhase} />
      </Activity>
      {forHeart && <LessonFlow lesson={forHeart} onLeave={backToLesson} onDone={backToLesson} />}
    </>
  );
}

function Results({ lesson, result, onDone }: { lesson: Lesson; result: LessonResult; onDone: () => void }) {
  const course = useCourse();
  const sound = useSound();
  const { progress, xpToday, finishLesson } = useProgress();
  const [reward, setReward] = useState<LessonReward | null>(null);
  const [showStreak, setShowStreak] = useState(false);

  useEffect(() => {
    setReward(finishLesson(result));
    sound.effect('win');
  }, [finishLesson, sound, result]);

  if (!reward) return null;
  if (showStreak)
    return (
      <Streak
        streak={reward.streak}
        days={lastSevenDays(progress.xpByDay, dayOf(Date.now()))}
        onContinue={onDone}
      />
    );
  return (
    <Complete
      lesson={lesson}
      topicName={findTopic(course, lesson.topicId ?? undefined)?.topic.name ?? null}
      reward={reward}
      right={result.answers.filter((answer) => answer.ok).length}
      total={result.answers.length}
      xpToday={xpToday}
      dailyGoal={progress.dailyGoal}
      hearts={lesson.kind === 'practice' ? progress.hearts : undefined}
      onContinue={reward.firstToday ? () => setShowStreak(true) : onDone}
    />
  );
}
