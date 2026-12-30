import { useEffect, useEffectEvent, useState } from 'react';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { AccountDialogs } from './AccountDialogs';
import { Title } from './emailCode';
import { useAddPasskey } from './useAddPasskey';

/** Where Google and the emailed code lead to. It goes on by itself, unless there's something to offer. */
export function SignedInPage({ onDone }: { onDone: () => void }) {
  const service = useAccountService();
  const [learner, setLearner] = useState<string | null>(null);
  const goOn = useEffectEvent(onDone);
  useTitle('Signed in');
  useEffect(() => {
    let isCurrent = true;
    async function look() {
      const account = await service?.read().catch(() => null);
      if (!isCurrent) return;
      const canOffer = account?.isOfferDue && account.hasJustSignedIn && service?.canUsePasskeys();
      if (canOffer) setLearner(account.learner);
      else goOn();
    }
    void look();
    return () => {
      isCurrent = false;
    };
  }, [service]);
  if (!learner) return <OnTheWay />;
  return (
    <>
      <PasskeyOffer learner={learner} onDone={onDone} />
      <AccountDialogs />
    </>
  );
}

/** Until the next page has loaded. */
export const OnTheWay = () => (
  <main className="grid min-h-dvh place-content-center px-5">
    <Title detail="Your progress is on its way.">You’re signed in</Title>
  </main>
);

function PasskeyOffer({ learner, onDone }: { learner: string; onDone: () => void }) {
  const service = useAccountService();
  const [isAdded, setAdded] = useState(false);
  const { problem, isBusy, add } = useAddPasskey(learner, {
    onAdded: () => setAdded(true),
    onTooLate: () => 'It’s been more than ten minutes since you signed in. You can add one in the settings.',
    onSignedOut: onDone,
  });
  function decline() {
    // When it doesn't arrive, the next sign-in asks again.
    service?.answerOffer(learner).catch(() => {});
    onDone();
  }
  return (
    <Screen
      footer={
        isAdded ? (
          <MainButton key="added" aria-describedby="offer-title offer-text" onClick={onDone}>
            Continue
          </MainButton>
        ) : (
          <>
            {problem && <Problem>{problem}</Problem>}
            <MainButton disabled={isBusy} aria-describedby="offer-title offer-text" onClick={add}>
              <Icon name="key" size={24} />
              Add a passkey
            </MainButton>
            <Button variant="secondary" disabled={isBusy} onClick={decline}>
              Not now
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col items-center gap-4.5 text-center">
        <Spotlight mood="happy" label="A happy stork" />
        <h1 id="offer-title" className="text-balance font-extrabold text-3xl leading-[1.15]">
          {isAdded ? 'Your passkey is ready' : 'Sign in faster next time'}
        </h1>
        <p id="offer-text" className="text-balance text-lg text-muted leading-[1.45]">
          {isAdded
            ? 'Choose “Use a passkey” the next time you sign in.'
            : 'With a passkey, you sign in with your face, your finger or your PIN. You can also add one later, in the settings.'}
        </p>
      </div>
    </Screen>
  );
}
