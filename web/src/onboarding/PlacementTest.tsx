import { useState } from 'react';
import { useCourse, useProgress } from '@/app/services';
import { SpeechMemory } from '@/exercises/speech';
import { LessonPlayer } from '@/player/LessonPlayer';
import type { Attempt, Verdict } from '@/types';
import { Button } from '@/ui/Button';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { MAX_QUESTIONS, nextQuestion, type PlacementAnswer, placementAfter } from './placement';

type Props = {
  /** Called once, when the level is known. */
  onPlaced: (level: number) => void;
  onStart: (level: number) => void;
  onSeePath: (level: number) => void;
  onQuit: () => void;
};

/** The placement test, then the level it found. Its answers cost no hearts and don't count as practice. */
export function PlacementTest({ onPlaced, onStart, onSeePath, onQuit }: Props) {
  const course = useCourse();
  const { recordPlacementAnswer } = useProgress();
  const [answers, setAnswers] = useState<PlacementAnswer[]>([]);
  const [question, setQuestion] = useState(() => nextQuestion(course, []));
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  if (!question) {
    const { level } = placementAfter(answers, course.levels.length);
    return <Placed level={level} onStart={() => onStart(level)} onSeePath={() => onSeePath(level)} />;
  }

  const check = (marked: Verdict, attempt: Attempt) => {
    recordPlacementAnswer({ itemId: question.step.itemId, ok: marked.ok, attempt });
    setVerdict(marked);
  };
  const goOn = () => {
    if (!verdict) return;
    const all = [...answers, { itemId: question.step.itemId, ok: verdict.ok }];
    const next = nextQuestion(course, all);
    setAnswers(all);
    setQuestion(next);
    setVerdict(null);
    if (!next) onPlaced(placementAfter(all, course.levels.length).level);
  };
  const results = [...answers.map((answer) => answer.ok), ...(verdict ? [verdict.ok] : [])];
  return (
    <SpeechMemory>
      <LessonPlayer
        step={question.step}
        position={answers.length}
        repeat={false}
        repeatsMisses={false}
        progress={answers.length / MAX_QUESTIONS}
        hearts={null}
        run={results.length - 1 - results.lastIndexOf(false)}
        verdict={verdict}
        onCheck={check}
        onContinue={goOn}
        onQuit={onQuit}
        onPauseListening={() => {}}
      />
    </SpeechMemory>
  );
}

function Placed({
  level,
  onStart,
  onSeePath,
}: {
  level: number;
  onStart: () => void;
  onSeePath: () => void;
}) {
  return (
    <Screen
      footer={
        <>
          <MainButton aria-describedby="placed-title placed-help" onClick={onStart}>
            Start the first lesson
          </MainButton>
          <Button variant="secondary" onClick={onSeePath}>
            Look around first
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-5.5 px-2 text-center">
        <Spotlight mood="happy" label="A happy stork" />
        <h1 id="placed-title" tabIndex={-1} className="outline-none font-extrabold text-3xl leading-[1.15]">
          You start at level {level}
        </h1>
        <p id="placed-help" className="text-lg text-muted leading-[1.45]">
          {level === 1
            ? 'A good place to begin. The first lessons are short.'
            : 'The levels before it stay open, in case you want to go back.'}
        </p>
      </div>
    </Screen>
  );
}
