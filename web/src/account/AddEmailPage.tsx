import { Navigate } from '@tanstack/react-router';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { AddressForm, CodeStep, NO_CONNECTION, StepPage, Title, useAttempt, useEmailCode } from './emailCode';
import { useAccount } from './useAccount';

type Props = { onDone: () => void };

const PROBLEMS = {
  taken: 'This address has an account of its own, so it can’t be added to yours.',
  'has-another': 'Your account already has an address that gets codes.',
  'too-long-ago': 'It’s been more than ten minutes since you signed in. Go back and sign in again first.',
  'signed-out': 'You’re not signed in to this account any more. Go back to your settings.',
};

/** Someone who signs in with Google adds an address that gets codes. */
export function AddEmailPage({ onDone }: Props) {
  const service = useAccountService();
  const account = useAccount();
  useTitle('Add your email');
  if (!service || account === 'failed')
    return (
      <StepPage canGoBack onBack={onDone}>
        <Title detail="There’s no connection right now, so you can’t add an address.">Add your email</Title>
      </StepPage>
    );
  if (!account) return <StepPage canGoBack onBack={onDone} />;
  // Only the settings lead here, and they know what is missing.
  if (!account.learner || !account.waysToSignIn.length) return <Navigate to="/settings" replace />;
  // Another tab can sign in as someone else. An address that was meant for one account mustn't end up in the other.
  return <Steps key={account.learner} learner={account.learner} onDone={onDone} />;
}

function Steps({ learner, onDone }: Props & { learner: string }) {
  const service = useAccountService();
  const { sent, step, setStep, code, address, setAddress, send, check, forget } = useEmailCode(learner);
  const attempt = useAttempt();

  async function add(digits: string) {
    if (!service) return NO_CONNECTION;
    return check(
      digits,
      (typed) => service.addEmail({ ...typed, learner }),
      (result) => {
        // The code still works for someone who only has to sign in again.
        if (result !== 'too-long-ago') forget();
        if (result === 'added') {
          onDone();
          return null;
        }
        setStep('address');
        return PROBLEMS[result];
      },
    );
  }

  function back() {
    if (step === 'address') return onDone();
    attempt.forget();
    setStep('address');
  }
  return (
    <StepPage canGoBack={!attempt.isBusy || step === 'address'} onBack={back}>
      {step === 'code' && sent ? (
        <CodeStep
          key={sent.worksUntil}
          {...attempt}
          action="Add this address"
          sent={sent}
          first={code}
          onCheck={add}
          onSend={send}
        />
      ) : (
        <>
          <Title detail="We’ll send you a code there. From then on, you can sign in with Google or with your email.">
            Add your email
          </Title>
          <AddressForm {...{ ...attempt, setAddress }} address={address ?? ''} onSend={send} />
        </>
      )}
    </StepPage>
  );
}
