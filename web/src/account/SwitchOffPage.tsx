import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useSwitchEmailOff } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Problem } from '@/ui/Problem';
import { NO_CONNECTION, StepPage, useAttempt } from './FormPage';

type Words = { question: string; answer: string; detail: string };

/** By the name in the link. */
const KINDS: Record<string, Words> = {
  streak: {
    question: 'Switch off streak reminders?',
    answer: 'Streak reminders are off',
    detail: 'We won’t email you any more when your streak is about to end.',
  },
  week: {
    question: 'Switch off weekly summaries?',
    answer: 'Weekly summaries are off',
    detail: 'We won’t email you any more about the week before.',
  },
  away: {
    question: 'Switch off emails after a break?',
    answer: 'Emails after a break are off',
    detail: 'We won’t email you any more when you’ve been away.',
  },
  all: {
    question: 'Switch off all reminders?',
    answer: 'All reminders are off',
    detail: 'You’ll only get emails about your account, such as codes to sign in.',
  },
};

export const canSwitchOff = (kind: string) => Object.hasOwn(KINDS, kind);

type Props = {
  /** From the link in an email. It says whose emails they are, so nobody has to sign in. */
  offKey: string;
  kind: string;
};

/** Opening it changes nothing, because some mail programs open every link to check it. */
export function SwitchOffPage({ offKey, kind }: Props) {
  const switchEmailOff = useSwitchEmailOff();
  const { problem, isBusy, run } = useAttempt();
  const [off, setOff] = useState<string | null>(null);
  const words = KINDS[off ?? kind];
  useTitle('Your emails');
  if (!words) return null;

  const switchOff = (which: string) =>
    run(async () => {
      try {
        await switchEmailOff(offKey, which);
        setOff(which);
        return null;
      } catch {
        return NO_CONNECTION;
      }
    });
  return (
    <StepPage
      title={off ? words.answer : words.question}
      detail={off ? 'One that’s already on its way can still arrive.' : words.detail}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          {off ? (
            <Button asChild>
              <Link to="/">Go to Learn</Link>
            </Button>
          ) : (
            <Button disabled={isBusy} onClick={() => switchOff(kind)}>
              Switch them off
            </Button>
          )}
          {off && off !== 'all' && (
            <Button variant="secondary" disabled={isBusy} onClick={() => switchOff('all')}>
              Switch off all reminders
            </Button>
          )}
          {off && (
            <Button asChild variant="link">
              <Link to="/settings/notifications">Choose your emails</Link>
            </Button>
          )}
          {!off &&
            // Leaving wouldn't stop what is on its way.
            (isBusy ? (
              <Button disabled variant="link">
                Keep them
              </Button>
            ) : (
              <Button asChild variant="link">
                <Link to="/">Keep them</Link>
              </Button>
            ))}
        </>
      }
    />
  );
}
