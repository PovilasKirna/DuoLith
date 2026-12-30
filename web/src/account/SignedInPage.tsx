import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { type Account, useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { MainButton, Screen, Spotlight } from '@/ui/Screen';
import { AccountDialogs } from './AccountDialogs';
import { Title } from './emailCode';
import { SecondStep } from './SecondStep';
import { arePasskeysOffered, type ReturnTo } from './SignInButtons';
import { useAddPasskey } from './useAddPasskey';

type Props = { returnTo: ReturnTo; onDone: () => void };

/** Where Google and the emailed code lead to. It goes on by itself, unless there's a second step or something to offer. */
export function SignedInPage({ returnTo, onDone }: Props) {
  const service = useAccountService();
  const [account, setAccount] = useState<Account | null>(null);
  const goOn = useEffectEvent(onDone);
  useTitle('Signed in');
  useEffect(() => {
    let isCurrent = true;
    async function look() {
      const found = await service?.read().catch(() => null);
      if (!isCurrent) return;
      const canAdd = found && (!found.hasTwoSteps || arePasskeysOffered(found, service));
      if (found?.needsSecondStep || (canAdd && found.isOfferDue && found.hasJustSignedIn)) setAccount(found);
      else goOn();
    }
    void look();
    return () => {
      isCurrent = false;
    };
  }, [service]);
  if (!service || !account) return <OnTheWay />;
  const canUsePasskeys = arePasskeysOffered(account, service);
  if (account.needsSecondStep)
    return <SecondStep returnTo={returnTo} canUsePasskeys={canUsePasskeys} onDone={() => setAccount(null)} />;
  if (!account.learner) return <OnTheWay />;
  return (
    <>
      <Offer
        learner={account.learner}
        canUsePasskeys={canUsePasskeys}
        hasApp={account.hasTwoSteps}
        onDone={onDone}
      />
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

type OfferProps = { learner: string; canUsePasskeys: boolean; hasApp: boolean; onDone: () => void };

function Offer({ learner, canUsePasskeys, hasApp, onDone }: OfferProps) {
  const service = useAccountService();
  const navigate = useNavigate();
  const [isAdded, setAdded] = useState(false);
  const { problem, isBusy, add } = useAddPasskey(learner, {
    onAdded: () => setAdded(true),
    onTooLate: () => 'It’s been more than ten minutes since you signed in. You can add one in the settings.',
    onSignedOut: onDone,
  });
  // When it doesn't arrive, the next sign-in asks again.
  const answer = () => void service?.answerOffer(learner).catch(() => {});
  function decline() {
    answer();
    onDone();
  }
  function goToApp() {
    answer();
    void navigate({ to: '/settings/two-step', replace: true });
  }
  const addApp = (
    <>
      <Icon name="lock" size={24} />
      Add an authenticator app
    </>
  );
  if (isAdded)
    return (
      <Message
        title="Your passkey is ready"
        footer={
          <MainButton key="added" aria-describedby="offer-title offer-text" onClick={onDone}>
            Continue
          </MainButton>
        }
      >
        Choose “Use a passkey” the next time you sign in.
      </Message>
    );
  return (
    <Message
      title={canUsePasskeys ? 'Sign in faster next time' : 'Keep your account safe'}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {canUsePasskeys ? (
            <>
              <MainButton disabled={isBusy} aria-describedby="offer-title offer-text" onClick={add}>
                <Icon name="key" size={24} />
                Add a passkey
              </MainButton>
              {!hasApp && (
                <Button variant="secondary" disabled={isBusy} onClick={goToApp}>
                  {addApp}
                </Button>
              )}
            </>
          ) : (
            <MainButton aria-describedby="offer-title offer-text" onClick={goToApp}>
              {addApp}
            </MainButton>
          )}
          <Button variant="link" size="sm" className="self-center" disabled={isBusy} onClick={decline}>
            Not now
          </Button>
        </>
      }
    >
      {canUsePasskeys
        ? `With a passkey, your face, finger or PIN is enough.${hasApp ? '' : ' An authenticator app makes signing in safer: you also type its code.'}`
        : 'With an authenticator app, you also type its code after Google or your email.'}
    </Message>
  );
}

function Message({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
  return (
    <Screen footer={footer}>
      <div className="flex flex-col items-center gap-4.5 text-center">
        <Spotlight mood="happy" label="A happy stork" />
        <h1 id="offer-title" className="text-balance font-extrabold text-3xl leading-[1.15]">
          {title}
        </h1>
        <p id="offer-text" className="text-balance text-lg text-muted leading-[1.45]">
          {children}
        </p>
      </div>
    </Screen>
  );
}
