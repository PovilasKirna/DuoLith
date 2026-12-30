import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Problem } from '@/ui/Problem';
import {
  AddressForm,
  type Attempt,
  CodeStep,
  NO_CONNECTION,
  StepPage,
  Title,
  useAttempt,
  useEmailCode,
} from './emailCode';
import { GoogleButton, useSignIn } from './GoogleButton';
import { type ReturnTo, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

type Props = { returnTo: ReturnTo; onBack: () => void };

/** Google, or an address that gets a code. Then the code, and for an address without an account a question. */
export function SignInPage({ returnTo, onBack }: Props) {
  const service = useAccountService();
  const { sent, step, setStep, code, address, setAddress, send, check, forget } = useEmailCode<
    'new' | 'done'
  >();
  const { google, ...attempt } = useWays(returnTo);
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
          service.open(returnTo);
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
  if (step === 'done')
    return (
      <main className="grid min-h-dvh place-content-center px-5">
        <Title detail="Your progress is on its way.">You’re signed in</Title>
      </main>
    );
  return (
    // The answer to a code would come too late for the page before.
    <StepPage canGoBack={!attempt.isBusy || step === 'address'} onBack={back}>
      {step === 'code' && sent ? (
        <CodeStep
          key={sent.worksUntil}
          {...attempt}
          action="Sign in"
          sent={sent}
          first={code}
          onCheck={signIn}
          onSend={send}
        />
      ) : step === 'new' && sent ? (
        <NewStep
          {...attempt}
          account={account}
          email={sent.email}
          google={google}
          onCreate={() => signIn(code, true)}
        />
      ) : (
        <AddressStep {...{ ...attempt, account, google, address, setAddress }} onSend={send} />
      )}
    </StepPage>
  );
}

type AddressProps = Attempt & {
  account: ReturnType<typeof useAccount>;
  google: ReturnType<typeof useSignIn>;
  address: string | null;
  setAddress: (typed: string) => void;
  onSend: (email: string) => Promise<string | null>;
};

function AddressStep({ account, google, address, ...form }: AddressProps) {
  const service = useAccountService();
  if (!service || account === 'failed')
    return <Title detail="There’s no connection right now, so you can’t sign in.">Sign in</Title>;
  if (!account) return null;

  const ways = waysOffered(account);
  if (!ways.length) return <Title detail="That isn’t possible right now. Please try later.">Sign in</Title>;
  // Someone who has to show again who they are.
  const known = account.waysToSignIn.find(({ way }) => way === 'email')?.address;
  return (
    <>
      <Title detail="Keep your progress, and go on from any device.">Sign in</Title>
      {ways.includes('google') && <GoogleButton {...google} />}
      {ways.length > 1 && (
        <p className="flex items-center gap-4 text-muted before:h-0.5 before:flex-1 before:bg-line after:h-0.5 after:flex-1 after:bg-line">
          or
        </p>
      )}
      {ways.includes('email') && <AddressForm {...form} address={address ?? known ?? ''} />}
    </>
  );
}

type NewProps = Pick<AddressProps, 'account' | 'google'> &
  Attempt & { email: string; onCreate: () => Promise<string | null> };

/** Otherwise someone who has used Google before would start again from nothing, and not know why. */
function NewStep({ problem, isBusy, run, account, email, google, onCreate }: NewProps) {
  const ways = waysOffered(account);
  const isGoogleLikely = account === 'failed' || ways.includes('google');
  return (
    <>
      <Title
        detail={
          <>
            Nobody has signed in with <b className="text-ink">{email}</b> before.
            {isGoogleLikely && ' If you used Google the last time, use it again to find your progress.'}
          </>
        }
      >
        Are you new here?
      </Title>
      <div className="flex flex-col gap-4">
        <Button disabled={isBusy || !account} onClick={() => run(onCreate)}>
          Make a new account
        </Button>
        {problem && <Problem>{problem}</Problem>}
        {ways.includes('google') && <GoogleButton {...google} />}
      </div>
    </>
  );
}

/** Google and the email. While one of them is busy, the other has to wait, and only the last one says what went wrong. */
function useWays(returnTo: ReturnTo) {
  const google = useSignIn(returnTo);
  const email = useAttempt();
  const isBusy = google.isBusy || email.isBusy;
  return {
    ...email,
    isBusy,
    run(attempt: () => Promise<string | null>) {
      google.forget();
      email.run(attempt);
    },
    google: {
      ...google,
      isBusy,
      signIn() {
        email.forget();
        google.signIn();
      },
    },
  };
}
