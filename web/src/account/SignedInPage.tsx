import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react';
import { type Account, useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { MainButton, Message, Screen } from '@/ui/Screen';
import { AccountDialogs } from './AccountDialogs';
import { Title } from './FormPage';
import type { ReturnTo } from './returnTo';
import { SecondStep } from './SecondStep';
import { arePasskeysOffered } from './SignInButtons';
import { useLatestAccount, useRefreshAccount } from './useAccount';
import { useAddPasskey } from './useAddPasskey';

type Props = { returnTo: ReturnTo; onDone: () => void };

/** Where Google and the emailed code lead to. It goes on by itself, unless there's a second step or something to offer. */
export function SignedInPage(props: Props) {
  const [tries, setTries] = useState(0);
  return <SignedIn key={tries} onRetry={() => setTries(tries + 1)} {...props} />;
}

function SignedIn({ returnTo, onDone, onRetry }: Props & { onRetry: () => void }) {
  const service = useAccountService();
  const latest = useEffectEvent(useLatestAccount());
  const [account, setAccount] = useState<Account | 'failed' | null>(null);
  const goOn = useEffectEvent(onDone);
  useTitle('Signed in');
  useEffect(() => {
    let isCurrent = true;
    async function look() {
      const found = service && (await latest().catch(() => 'failed' as const));
      if (!isCurrent) return;
      // There can be a second step, so it can't go on by itself.
      if (found === 'failed') return setAccount(found);
      const canAdd = found && (!found.hasTwoSteps || arePasskeysOffered(found, service));
      if (found?.needsSecondStep || (canAdd && found.isOfferDue && found.hasJustSignedIn)) setAccount(found);
      else goOn();
    }
    void look();
    return () => {
      isCurrent = false;
    };
  }, [service]);
  if (account === 'failed') return <NoConnection onRetry={onRetry} onDone={onDone} />;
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

type NoConnectionProps = { onRetry: () => void; onDone: () => void };

const NoConnection = ({ onRetry, onDone }: NoConnectionProps) => (
  <Offered
    mood="sad"
    title="No connection"
    footer={
      <>
        <Button variant="link" onClick={onDone}>
          Go on without it
        </Button>
        <MainButton aria-describedby="offer-title offer-text" onClick={onRetry}>
          Try again
        </MainButton>
      </>
    }
  >
    We can’t see yet whether signing in worked, or whether there’s one more step.
  </Offered>
);

/** Until the next page has loaded. */
export function OnTheWay() {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that they used is gone.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <Screen>
      <Title ref={heading} detail="Your progress is on its way.">
        You’re signed in
      </Title>
    </Screen>
  );
}

type OfferProps = { learner: string; canUsePasskeys: boolean; hasApp: boolean; onDone: () => void };

function Offer({ learner, canUsePasskeys, hasApp, onDone }: OfferProps) {
  const service = useAccountService();
  const refresh = useRefreshAccount();
  const navigate = useNavigate();
  const [isAdded, setAdded] = useState(false);
  const { problem, isBusy, add } = useAddPasskey(learner, {
    onAdded() {
      setAdded(true);
      void refresh();
    },
    onTooLate: () => 'It’s been more than ten minutes since you signed in. You can add one in the settings.',
    onSignedOut: onDone,
  });
  // When it doesn't arrive, the next sign-in asks again.
  const answer = () =>
    void service
      ?.answerOffer(learner)
      .then(refresh)
      .catch(() => {});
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
      Add an authenticator
    </>
  );
  if (isAdded)
    return (
      <Offered
        title="Your passkey is ready"
        footer={
          <MainButton key="added" aria-describedby="offer-title offer-text" onClick={onDone}>
            Continue
          </MainButton>
        }
      >
        Choose “Use a passkey” the next time you sign in.
      </Offered>
    );
  return (
    <Offered
      title={canUsePasskeys ? 'Sign in faster next time' : 'Keep your account safe'}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button variant="link" disabled={isBusy} onClick={decline}>
            Not now
          </Button>
          {canUsePasskeys ? (
            <>
              {!hasApp && (
                <Button variant="secondary" disabled={isBusy} onClick={goToApp}>
                  {addApp}
                </Button>
              )}
              <MainButton disabled={isBusy} aria-describedby="offer-title offer-text" onClick={add}>
                <Icon name="key" size={24} />
                Add a passkey
              </MainButton>
            </>
          ) : (
            <MainButton aria-describedby="offer-title offer-text" onClick={goToApp}>
              {addApp}
            </MainButton>
          )}
        </>
      }
    >
      {canUsePasskeys
        ? `A passkey only needs your face, finger or PIN.${hasApp ? '' : ' An authenticator app asks for a code too.'}`
        : 'With an authenticator app, you also type its code after Google or your email.'}
    </Offered>
  );
}

type OfferedProps = { mood?: 'happy' | 'sad'; title: string; footer: ReactNode; children: ReactNode };

function Offered({ mood = 'happy', title, footer, children }: OfferedProps) {
  return (
    <Screen footer={footer}>
      <Message mood={mood} label={`A ${mood} stork`} id="offer" title={title}>
        {children}
      </Message>
    </Screen>
  );
}
