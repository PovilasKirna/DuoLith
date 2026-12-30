import { useEffect, useEffectEvent } from 'react';
import { useProgress } from '@/app/services';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

/** How many finished lessons it takes to offer it, and to offer it again. */
const OFFERS = [3, 10, 30];

/** The ways to offer, now that there were `before` finished lessons and maybe one more since. Mostly none. */
export function useSignInOffer(before: number): string[] {
  const now = Object.keys(useProgress().progress.lessonsDone).length;
  const isTime = OFFERS.some((count) => before < count && count <= now);
  const account = useAccount(isTime);
  const isGuest = account !== 'failed' && !account?.waysToSignIn.length;
  return isTime && isGuest ? waysOffered(account) : [];
}

export function KeepProgress({ ways, onContinue }: { ways: string[]; onContinue: () => void }) {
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
          <SignInButtons ways={ways} returnTo="/" />
          {/* It has the focus, so that pressing Enter through the results doesn't end at Google. */}
          <MainButton variant="secondary" aria-describedby="keep-title keep-text" onClick={onContinue}>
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
