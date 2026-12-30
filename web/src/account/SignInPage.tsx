import type { ComponentProps } from 'react';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Problem } from '@/ui/Problem';
import { CodePage, useEmailCode } from './emailCode';
import { ADDRESS, type Attempt, FieldPage, NO_CONNECTION, StepPage, useAttempt } from './FormPage';
import { GoogleButton } from './GoogleButton';
import { PasskeyButton } from './PasskeyButton';
import { pageAfter, type ReturnTo } from './returnTo';
import { OnTheWay } from './SignedInPage';
import { arePasskeysOffered, useWays, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

type Props = { returnTo: ReturnTo; onBack: () => void };

/** Google, a passkey, or an address that gets a code. Then the code, and for an address without an account a question. */
export function SignInPage({ returnTo, onBack }: Props) {
  const service = useAccountService();
  const { sent, step, setStep, code, address, setAddress, send, check, forget } = useEmailCode<
    'new' | 'done'
  >();
  const { google, passkey, ...attempt } = useAllWays(returnTo);
  const account = useAccount();
  useTitle('Sign in');

  async function signIn(digits: string, mayCreate = false) {
    if (!service) return NO_CONNECTION;
    return check(
      digits,
      (typed) => service.checkCode({ ...typed, mayCreate }),
      (result) => {
        if (result === 'no-account') setStep('new');
        else {
          forget();
          setStep('done');
          service.open(pageAfter(returnTo));
        }
        return null;
      },
    );
  }

  function back() {
    if (step === 'address') return onBack();
    attempt.forget();
    setStep('address');
  }
  if (step === 'done') return <OnTheWay />;
  if (step === 'code' && sent)
    return (
      <CodePage
        key={sent.worksUntil}
        {...{ attempt, sent }}
        onBack={back}
        action="Sign in"
        first={code}
        onCheck={signIn}
        onSend={send}
      />
    );
  if (step === 'new' && sent)
    return (
      <NewPage
        {...{ attempt, account, google }}
        onBack={back}
        email={sent.email}
        onCreate={() => signIn(code, true)}
      />
    );
  return (
    <AddressPage
      {...{ attempt, account, google, passkey, address, setAddress }}
      onBack={back}
      onSend={send}
    />
  );
}

type AddressProps = {
  attempt: Attempt;
  onBack: () => void;
  account: ReturnType<typeof useAccount>;
  google: ComponentProps<typeof GoogleButton>;
  passkey: ComponentProps<typeof PasskeyButton>;
  address: string | null;
  setAddress: (typed: string) => void;
  onSend: (email: string) => Promise<string | null>;
};

function AddressPage({
  attempt,
  onBack,
  account,
  google,
  passkey,
  address,
  setAddress,
  onSend,
}: AddressProps) {
  const service = useAccountService();
  const page = { title: 'Sign in', onBack };
  if (!service || account === 'failed')
    return <StepPage {...page} detail="There’s no connection right now, so you can’t sign in." />;
  if (!account) return <StepPage onBack={onBack} />;

  const ways = waysOffered(account);
  const canUsePasskeys = arePasskeysOffered(account, service);
  if (!ways.length && !canUsePasskeys)
    return <StepPage {...page} detail="That isn’t possible right now. Please try later." />;
  const detail = 'Keep your progress, and go on from any device.';
  const others = (
    <>
      {canUsePasskeys && <PasskeyButton {...passkey} />}
      {ways.includes('google') && <GoogleButton {...google} />}
    </>
  );
  if (!ways.includes('email')) return <StepPage {...page} detail={detail} footer={others} />;
  // Someone who has to show again who they are.
  const known = account.waysToSignIn.find(({ way }) => way === 'email')?.address;
  return (
    <FieldPage
      {...{ ...ADDRESS, ...page, attempt, detail, onSend }}
      value={address ?? known ?? ''}
      onType={setAddress}
      more={others}
    />
  );
}

type NewProps = Pick<AddressProps, 'attempt' | 'onBack' | 'account' | 'google'> & {
  email: string;
  onCreate: () => Promise<string | null>;
};

/** Otherwise someone who has used Google before would start again from nothing, and not know why. */
function NewPage({ attempt, onBack, account, email, google, onCreate }: NewProps) {
  const { problem, isBusy, run } = attempt;
  const ways = waysOffered(account);
  const isGoogleLikely = account === 'failed' || ways.includes('google');
  return (
    <StepPage
      title="Are you new here?"
      detail={
        <>
          Nobody has signed in with <b className="text-ink">{email}</b> before.
          {isGoogleLikely && ' If you used Google the last time, use it again to find your progress.'}
        </>
      }
      {...{ isBusy, onBack }}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {ways.includes('google') && <GoogleButton {...google} />}
          <Button disabled={isBusy || !account} onClick={() => run(onCreate)}>
            Make a new account
          </Button>
        </>
      }
    />
  );
}

/** The buttons and the email. While one of them is busy, the others have to wait. */
function useAllWays(returnTo: ReturnTo) {
  const buttons = useWays(returnTo);
  const email = useAttempt();
  const isBusy = buttons.isBusy || email.isBusy;
  const oneOf = <Way extends { signIn(): void }>(way: Way) => ({
    ...way,
    isBusy,
    signIn() {
      email.forget();
      way.signIn();
    },
  });
  return {
    ...email,
    isBusy,
    run(attempt: () => Promise<string | null>) {
      buttons.forget();
      email.run(attempt);
    },
    google: oneOf(buttons.google),
    passkey: oneOf(buttons.passkey),
  };
}
