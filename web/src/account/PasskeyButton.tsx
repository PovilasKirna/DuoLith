import { useState } from 'react';
import { useAccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { NO_CONNECTION, useAttempt } from './emailCode';
import { whyNot } from './GoogleButton';
import { useBackAgain } from './useBackAgain';

const PROBLEMS = {
  // Browsers don't say which of these it was, so that no website can find out who has a passkey.
  cancelled: 'That didn’t work. If you have no passkey here yet, sign in another way.',
  refused: 'This passkey doesn’t work any more. Sign in another way.',
  ended: 'That took too long. Please try again.',
};

/** @param returnTo The page that opens once someone has signed in. */
export function usePasskey(returnTo: string) {
  const service = useAccountService();
  const { problem, isBusy, run, forget } = useAttempt();
  const [isDone, setDone] = useState(false);
  useBackAgain(() => setDone(false));
  return {
    problem,
    /** Also until the page has loaded again. */
    isBusy: isBusy || isDone,
    forget,
    signIn: () =>
      run(async () => {
        if (!service) return NO_CONNECTION;
        try {
          const result = await service.signInWithPasskey();
          if (result !== 'signed-in') return PROBLEMS[result];
          setDone(true);
          service.open(returnTo);
          return null;
        } catch (error) {
          return whyNot(error, NO_CONNECTION);
        }
      }),
  };
}

type Props = Pick<ReturnType<typeof usePasskey>, 'problem' | 'isBusy' | 'signIn'>;

export function PasskeyButton({ problem, isBusy, signIn }: Props) {
  return (
    <>
      <Button variant="secondary" className="px-3" disabled={isBusy} onClick={signIn}>
        <Icon name="key" size={24} />
        Use a passkey
      </Button>
      {problem && <Problem>{problem}</Problem>}
    </>
  );
}
