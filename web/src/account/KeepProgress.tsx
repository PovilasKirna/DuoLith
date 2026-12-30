import { useEffect, useEffectEvent } from 'react';
import { useProgress } from '@/app/services';
import { MainButton, Message, Screen } from '@/ui/Screen';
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
          <MainButton
            variant="link"
            size="sm"
            className="self-center"
            aria-describedby="keep-title keep-text"
            onClick={onContinue}
          >
            Not now
          </MainButton>
        </>
      }
    >
      <Message mood="happy" label="A happy stork" id="keep" title="Keep your progress">
        You’ve finished {count} lessons, and only this browser can open them. Sign in, and you can go on from
        any device.
      </Message>
    </Screen>
  );
}
