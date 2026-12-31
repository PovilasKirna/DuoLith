import { Activity, useCallback, useEffect, useEffectEvent, useState } from 'react';
import { KeepProgress, useSignInOffer } from '@/account/KeepProgress';
import { type LessonResult, type LessonReward, useCourse, useProgress, useSound } from '@/app/services';
import { dayOf } from '@/engine/progress';
import { progressShare, type Session, stepsToRepeat } from '@/engine/session';
import type { PracticeWay } from '@/engine/steps';
import { currentLesson, findTopic, lessonsIn } from '@/layout/coursePath';
import { useMoment } from '@/moments/useMoment';
import { practiceLesson } from '@/pages/practiceKinds';
import { Complete } from '@/results/Complete';
import { Missed } from '@/results/Missed';
import { OutOfHearts } from '@/results/OutOfHearts';
import { lastSevenDays, Streak } from '@/results/Streak';
import type { Item, Lesson } from '@/types';
import { LessonRun } from './LessonRun';
import { forgetLesson, HEART_KEY, type SavedLesson, savedLesson, saveLesson } from './savedLesson';
import { TopBar } from './TopBar';

type Props = {
  lesson: Lesson;
  /** What came with the lesson as wrong answers. */
  wrongOptions?: Item[];
  /** Asks for the hard lesson, for gold. */
  hard?: boolean;
  /** Which visit of the page this is. The lesson goes on after a refresh, which is the same visit. */
  visit?: string;
  /** Where it's kept for that. A practice for a heart has its own place, so that the lesson keeps its own too. */
  saveAs?: string;
  way?: PracticeWay;
  /** Left before the end. */
  onLeave: () => void;
  /** What it returns can be a promise, for when the next page is there. */
  onDone: () => unknown;
};

/** A lesson with everything around it: the second round, winning a heart back, and the results. */
export function LessonFlow({
  lesson,
  wrongOptions,
  hard,
  visit: visitNow,
  saveAs,
  way,
  onLeave,
  onDone,
}: Props) {
  // The address changes before this page is gone. This lesson mustn't be saved as part of that next visit.
  const [visit] = useState(visitNow);
  const course = useCourse();
  const sound = useSound();
  const store = useProgress();
  const [forHeart, setForHeart] = useState<Lesson | null>(() =>
    visit && !saveAs ? (savedLesson(visit, course, HEART_KEY)?.session.lesson ?? null) : null,
  );
  const backToLesson = () => {
    forgetLesson(HEART_KEY);
    setForHeart(null);
  };
  const [saved] = useState(() => (visit ? savedLesson(visit, course, saveAs) : null));
  const save = useCallback(
    (session: Session, reward: LessonReward | null = null, isLeft = false) => {
      // The results are saved together with their reward, by the page that shows them.
      if (visit && (reward || session.phase !== 'finished'))
        saveLesson(visit, course, { session, reward, isLeft }, saveAs);
    },
    [visit, course, saveAs],
  );

  const renderPhase = (session: Session, goOn: () => void) => {
    if (session.phase === 'interlude')
      return (
        <Missed
          count={stepsToRepeat(session)}
          bar={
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
    return (
      session.result && (
        <Results
          lesson={lesson}
          result={session.result}
          // Only a refresh can have them finished from the start.
          resumed={saved?.session.phase === 'finished' ? saved : null}
          onCounted={(reward) => save(session, reward)}
          onLeft={(reward) => save(session, reward, true)}
          onDone={onDone}
        />
      )
    );
  };

  return (
    <>
      {/* The lesson keeps its place while a practice for a heart is on screen, and goes on when it comes back. */}
      <Activity mode={forHeart ? 'hidden' : 'visible'}>
        <LessonRun
          lesson={lesson}
          wrongOptions={wrongOptions}
          hard={hard}
          way={way}
          saved={saved?.session}
          onChange={save}
          onQuit={onLeave}
          renderPhase={renderPhase}
        />
      </Activity>
      {forHeart && (
        <LessonFlow
          lesson={forHeart}
          visit={visit}
          saveAs={HEART_KEY}
          onLeave={backToLesson}
          onDone={backToLesson}
        />
      )}
    </>
  );
}

type ResultsProps = {
  lesson: Lesson;
  result: LessonResult;
  /** After a refresh. The reward is missing when it came before the lesson was counted. */
  resumed: SavedLesson | null;
  onCounted: (reward: LessonReward) => void;
  /** Called before the moment that leads back to the path. */
  onLeft: (reward: LessonReward) => void;
  onDone: () => unknown;
};

function Results({ lesson, result, resumed, onCounted, onLeft, onDone }: ResultsProps) {
  const course = useCourse();
  const sound = useSound();
  const { progress, xpToday, finishLesson, stepProgress } = useProgress();
  const [reward, setReward] = useState(resumed?.reward ?? null);
  const [page, setPage] = useState<'complete' | 'streak' | 'sign in'>('complete');
  const [lessonsBefore] = useState(() => Object.keys(progress.lessonsDone).length);
  const waysToSignIn = useSignInOffer(lessonsBefore);
  const keep = useEffectEvent(onCounted);
  const showMoment = useMoment();
  const topic = findTopic(course, lesson.topicId ?? undefined);

  useEffect(() => {
    if (resumed?.reward) return;
    const earned = finishLesson(result);
    keep(earned);
    sound.effect('win');
    if (earned.turnedGold && !resumed) showMoment({ kind: 'gold' }, () => setReward(earned));
    else setReward(earned);
  }, [resumed, finishLesson, sound, result, showMoment]);

  if (!reward) return null;
  const leave = () => {
    const isSectionDone =
      reward.finishedStep && topic?.topic.lessons.every((each) => stepProgress(each).isDone);
    if (!topic || !isSectionDone || resumed?.isLeft) return onDone();
    onLeft(reward);
    const { topic: done, level } = topic;
    const next = currentLesson(lessonsIn(level), stepProgress);
    showMoment(
      {
        kind: 'section',
        level: level.number,
        done,
        next: level.topics.find(({ id }) => id === next?.topicId) ?? null,
      },
      onDone,
    );
  };
  const finish = waysToSignIn.length ? () => setPage('sign in') : leave;
  if (page === 'sign in') return <KeepProgress ways={waysToSignIn} onContinue={leave} />;
  if (page === 'streak')
    return (
      <Streak
        streak={reward.streak}
        days={lastSevenDays(progress.xpByDay, dayOf(Date.now()))}
        onContinue={finish}
      />
    );
  return (
    <Complete
      lesson={lesson}
      topicName={topic?.topic.name ?? null}
      play={result.play}
      step={stepProgress(lesson)}
      reward={reward}
      right={result.answers.filter((answer) => answer.ok).length}
      total={result.answers.length}
      xpToday={xpToday}
      dailyGoal={progress.dailyGoal}
      hearts={lesson.kind === 'practice' ? progress.hearts : undefined}
      onContinue={reward.firstToday ? () => setPage('streak') : finish}
    />
  );
}
