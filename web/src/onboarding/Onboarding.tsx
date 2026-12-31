import { useEffect, useRef, useState } from 'react';
import type { LearningReason } from '@/types';
import { PlacementIntro } from './PlacementIntro';
import { GoalQuestion, ReasonQuestion } from './questions';

export type OnboardingResult = {
  reason: LearningReason;
  dailyGoal: number;
  start: 'beginning' | 'placement';
};

type Page = 'reason' | 'goal' | 'placement';

type Props = {
  /** Then they can take the placement test. */
  knowsSome?: boolean;
  onBack: () => void;
  onDone: (result: OnboardingResult) => void;
};

/** The first visit: why you're learning and your daily goal, then the first lesson or the placement test. */
export function Onboarding({ knowsSome, onBack, onDone }: Props) {
  const [page, setPage] = useState<Page>('reason');
  const [reason, setReason] = useState<LearningReason | null>(null);
  const [dailyGoal, setDailyGoal] = useState(20);

  const root = useRef<HTMLDivElement>(null);
  const shown = useRef<Page>(null);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    root.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [page]);

  const finish = (start: OnboardingResult['start']) => {
    if (reason) onDone({ reason, dailyGoal, start });
  };

  return (
    <div ref={root}>
      {page === 'reason' && (
        <ReasonQuestion
          value={reason}
          onChange={setReason}
          onBack={onBack}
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
