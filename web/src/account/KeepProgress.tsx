import { useEffect, useEffectEvent } from 'react';
import { useProgress } from '@/app/services';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { GoogleButton } from './GoogleButton';
import { useAccount } from './useAccount';

/** How many finished lessons it takes to offer it, and to offer it again. */
const OFFERS = [3, 10, 30];

/** Whether to offer signing in, now that there were `before` finished lessons and maybe one more since. */
export function useSignInOffer(before: number): boolean {
  const now = Object.keys(useProgress().progress.lessonsDone).length;
  const isTime = OFFERS.some((count) => before < count && count <= now);
  const account = useAccount(isTime);
  return (
    isTime &&
    account !== null &&
    account !== 'failed' &&
    !account.waysToSignIn.length &&
    account.offered.includes('google')
  );
}

export function KeepProgress({ onContinue }: { onContinue: () => void }) {
  const count = Object.keys(useProgress().progress.lessonsDone).length;
  const account = useAccount();
  const isSignedIn = account !== null && account !== 'failed' && account.waysToSignIn.length > 0;
  const goOn = useEffectEvent(onContinue);
  // They did it in another tab meanwhile.
  useEffect(() => {
    if (isSignedIn) goOn();
  }, [isSignedIn]);
  return (
    <Screen
      footer={
        <>
          <GoogleButton returnTo="/" />
          {/* It has the focus, so that pressing Enter through the results doesn't end at Google. */}
          <MainButton tone="plain" aria-describedby="keep-title keep-text" onClick={onContinue}>
            Not now
          </MainButton>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4.5 text-center">
        <Spotlight mood="happy" label="A happy stork" />
        <h1 id="keep-title" className="text-balance font-extrabold text-3xl leading-[1.15]">
          Keep your progress
        </h1>
        <p id="keep-text" className="text-balance text-lg text-muted leading-[1.45]">
          You’ve finished {count} lessons, and only this browser can open them. Sign in, and you can go on
          from any device.
        </p>
      </div>
    </Screen>
  );
}
