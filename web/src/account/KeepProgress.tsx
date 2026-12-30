import { useEffect, useEffectEvent } from 'react';
import { useProgress } from '@/app/services';
import { MainButton, Message, Screen } from '@/ui/Screen';
import { SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

/** How many finished steps it takes to offer it, and to offer it again. The first one has three lessons. */
const OFFERS = [1, 4, 12];

/** The ways to offer, now that there were `before` finished steps and maybe one more since. Mostly none. */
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
          {/* It has the focus, so that pressing Enter through the results doesn't end at Google. */}
          <MainButton variant="link" aria-describedby="keep-title keep-text" onClick={onContinue}>
            Not now
          </MainButton>
          <SignInButtons ways={ways} returnTo="/" />
        </>
      }
    >
      <Message mood="happy" label="A happy stork" id="keep" title="Keep your progress">
        You’ve finished {count === 1 ? 'one step' : `${count} steps`}, and only this browser can open them.
        Sign in, and you can go on from any device.
      </Message>
    </Screen>
  );
}
