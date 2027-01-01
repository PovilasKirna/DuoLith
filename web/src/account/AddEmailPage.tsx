import { Navigate } from '@tanstack/react-router';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { CodePage, useEmailCode } from './emailCode';
import { ADDRESS, FieldPage, NO_CONNECTION, StepPage, useAttempt } from './FormPage';
import { useAccount, useRefreshAccount } from './useAccount';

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
      <StepPage
        title="Add your email"
        detail="There’s no connection right now, so you can’t add an address."
        onBack={onDone}
      />
    );
  if (!account) return <StepPage onBack={onDone} />;
  // Only the settings lead here, and they know what is missing.
  if (!account.learner || !account.waysToSignIn.length) return <Navigate to="/settings" replace />;
  // Another tab can sign in as someone else. An address that was meant for one account mustn't end up in the other.
  return <Steps key={account.learner} learner={account.learner} onDone={onDone} />;
}

function Steps({ learner, onDone }: Props & { learner: string }) {
  const service = useAccountService();
  const { sent, step, setStep, code, address, setAddress, send, check, forget } = useEmailCode(learner);
  const refresh = useRefreshAccount();
  const attempt = useAttempt();

  async function add(digits: string) {
    if (!service) return NO_CONNECTION;
    return check(
      digits,
      (typed) => service.addEmail({ ...typed, learner }),
      async (result) => {
        // The code still works for someone who only has to sign in again.
        if (result !== 'too-long-ago') forget();
        if (result === 'added') {
          await refresh(); // The settings show it at once.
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
  if (step === 'code' && sent)
    return (
      <CodePage
        key={sent.worksUntil}
        {...{ attempt, sent }}
        onBack={back}
        action="Add this address"
        first={code}
        onCheck={add}
        onSend={send}
      />
    );
  return (
    <FieldPage
      {...ADDRESS}
      attempt={attempt}
      title="Add your email"
      detail="We’ll send you a code there. From then on, you can sign in with Google or with your email."
      onBack={back}
      value={address ?? ''}
      onType={setAddress}
      onSend={send}
    />
  );
}
