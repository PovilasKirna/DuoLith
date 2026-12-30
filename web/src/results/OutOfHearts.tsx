import { useEffect, useState } from 'react';
import { useProgress } from '@/app/services';
import { Button } from '@/ui/Button';
import { Heart } from '@/ui/Icon';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';

type Props = {
  /** When the next heart comes back, in milliseconds, or null when that isn't known. */
  nextHeartAt: number | null;
  onPractise: () => void;
  onLeave: () => void;
};

export function OutOfHearts({ nextHeartAt, onPractise, onLeave }: Props) {
  const minutes = useMinutesUntil(nextHeartAt);
  const { leaveEarly } = useProgress();
  const leave = () => {
    leaveEarly();
    onLeave();
  };
  return (
    <Screen
      footer={
        <>
          <Button variant="secondary" onClick={leave}>
            Leave lesson
          </Button>
          <MainButton aria-describedby="hearts-title hearts-help" onClick={onPractise}>
            Practise for a heart
          </MainButton>
        </>
      }
    >
      <div className="flex flex-col items-center gap-6 px-2 text-center">
        <Spotlight mood="sad" label="The stork, not impressed" />
        <div role="img" aria-label="0 of 5 hearts" className="flex w-full justify-center gap-2">
          {[1, 2, 3, 4, 5].map((heart) => (
            <Heart key={heart} size={50} empty className="h-auto min-w-0 max-w-[50px] flex-1" />
          ))}
        </div>
        <h1 id="hearts-title" tabIndex={-1} className="outline-none font-extrabold text-3xl leading-[1.1]">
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
