import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { LearningReason } from '@/types';
import { PlacementIntro } from './PlacementIntro';
import { GoalQuestion, ReasonQuestion } from './questions';
import { Welcome } from './Welcome';

export type OnboardingResult = {
  reason: LearningReason;
  dailyGoal: number;
  start: 'beginning' | 'placement';
};

type Page = 'welcome' | 'reason' | 'goal' | 'placement';

type Props = {
  onDone: (result: OnboardingResult) => void;
  /** Links on the first page. */
  footer?: ReactNode;
};

/** The first visit: why you're learning and your daily goal, then the first lesson or the placement test. */
export function Onboarding({ onDone, footer }: Props) {
  const [page, setPage] = useState<Page>('welcome');
  const [knowsSome, setKnowsSome] = useState(false);
  const [reason, setReason] = useState<LearningReason | null>(null);
  const [dailyGoal, setDailyGoal] = useState(20);

  const root = useRef<HTMLDivElement>(null);
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    root.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [page]);

  const begin = (knows: boolean) => {
    setKnowsSome(knows);
    setPage('reason');
  };
  const finish = (start: OnboardingResult['start']) => {
    if (reason) onDone({ reason, dailyGoal, start });
  };

  return (
    <div ref={root}>
      {page === 'welcome' && (
        <Welcome onNew={() => begin(false)} onKnowsSome={() => begin(true)} footer={footer} />
      )}
      {page === 'reason' && (
        <ReasonQuestion
          value={reason}
          onChange={setReason}
          onBack={() => setPage('welcome')}
          onContinue={() => setPage('goal')}
        />
      )}
      {page === 'goal' && (
        <GoalQuestion
          value={dailyGoal}
          onChange={setDailyGoal}
          onBack={() => setPage('reason')}
          onContinue={() => (knowsSome ? setPage('placement') : finish('beginning'))}
        />
      )}
      {page === 'placement' && (
        <PlacementIntro
          onBack={() => setPage('goal')}
          onTest={() => finish('placement')}
          onBeginning={() => finish('beginning')}
        />
      )}
    </div>
  );
}
