import { useEffect, useState } from 'react';
import { MainButton, Screen, Spotlight } from '@/onboarding/Screen';
import { Button } from '@/ui/Button';

type Props = {
  /** When the next heart comes back, in milliseconds, or null when that isn't known. */
  nextHeartAt: number | null;
  onPractise: () => void;
  onLeave: () => void;
};

export function OutOfHearts({ nextHeartAt, onPractise, onLeave }: Props) {
  const minutes = useMinutesUntil(nextHeartAt);
  return (
    <Screen
      footer={
        <>
          <MainButton aria-describedby="hearts-title hearts-help" onClick={onPractise}>
            Practise for a heart
          </MainButton>
          <Button tone="plain" onClick={onLeave}>
            Leave lesson
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-6 px-2 text-center">
        <Spotlight mood="sad" label="The stork, not impressed" />
        <div role="img" aria-label="0 of 5 hearts" className="flex w-full justify-center gap-2">
          {[1, 2, 3, 4, 5].map((heart) => (
            <svg
              key={heart}
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="min-w-0 max-w-[50px] flex-1 fill-line"
            >
              <path d="M12 21C4 15 2 11 2 7.8 2 4.5 4.5 2.5 7 2.5c2.2 0 4 1.2 5 3 1-1.8 2.8-3 5-3 2.5 0 5 2 5 5.3 0 3.2-2 7.2-10 13.2z" />
            </svg>
          ))}
        </div>
        <h1 id="hearts-title" className="font-extrabold text-[2.125rem] leading-[1.1]">
          Out of hearts
        </h1>
        <p id="hearts-help" className="text-lg text-muted leading-[1.45]">
          A short practice wins one back now.
          {minutes !== null &&
            ` Or wait: the next one comes in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`}
        </p>
      </div>
    </Screen>
  );
}

/** Whole minutes left, never less than one. Counts down while the screen is open. */
function useMinutesUntil(time: number | null): number | null {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  return time === null ? null : Math.max(1, Math.ceil((time - now) / 60_000));
}
