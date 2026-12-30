import { useAccountService } from '@/app/services';
import { NO_CONNECTION, useAttempt } from './emailCode';

const PROBLEMS = {
  cancelled: 'No passkey was added.',
  'already-there': 'This device already has a passkey for your account.',
  refused: 'That didn’t work. Please try again.',
  ended: 'That took too long. Please try again.',
  'too-many': 'You have 20 passkeys, and that’s the most. Remove one first.',
};

type Then = {
  onAdded: () => void | Promise<void>;
  /** The last sign-in is too long ago. What it gives back is shown as the problem. */
  onTooLate: () => string | null;
  /** The account isn't signed in here any more. */
  onSignedOut: () => void;
};

export function useAddPasskey(learner: string, { onAdded, onTooLate, onSignedOut }: Then) {
  const service = useAccountService();
  const { problem, isBusy, run } = useAttempt();
  const add = () =>
    run(async () => {
      if (!service) return NO_CONNECTION;
      try {
        const result = await service.addPasskey(learner);
        if (result === 'too-long-ago') return onTooLate();
        if (result === 'added') await onAdded();
        else if (result === 'signed-out') onSignedOut();
        else return PROBLEMS[result];
        return null;
      } catch {
        return NO_CONNECTION;
      }
    });
  return { problem, isBusy, add };
}
