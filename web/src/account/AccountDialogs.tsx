import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import {
  type Account,
  type AccountService,
  type SignInProblem as Reason,
  useAccountService,
} from '@/app/services';
import { Button, Buttons } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Problem } from '@/ui/Problem';
import { useLatestAccount } from './useAccount';

/** What someone who comes back from Google may have to hear. For pages where a dialog doesn't interrupt a lesson. */
export function AccountDialogs() {
  const service = useAccountService();
  if (!service) return null;
  return (
    <>
      <JoinQuestion service={service} />
      <SignInProblem service={service} />
    </>
  );
}

/** Until the app is loaded again, for all pages. */
const later = new WeakSet<AccountService>();

function JoinQuestion({ service }: { service: AccountService }) {
  const isAsked = useSyncExternalStore(service.subscribe, service.isAsked);
  const [isLater, setLater] = useState(later.has(service));
  const [hasFailed, setFailed] = useState(false);
  const answer = (add: boolean) =>
    service.answer(add).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  const notNow = () => {
    later.add(service);
    setLater(true);
  };
  return (
    <Dialog open={isAsked && !isLater} onOpenChange={(open) => !open && notNow()}>
      <DialogContent uninvited>
        <DialogTitle>Add the progress from this browser?</DialogTitle>
        <DialogDescription>
          Someone learned here without signing in. If it was you, add it to your account. If not, leave it
          out. You can’t change this later.
        </DialogDescription>
        {hasFailed && (
          <Problem>This browser has no space left to save your answer. Make some room and try again.</Problem>
        )}
        <Buttons>
          <Button variant="link" onClick={notNow}>
            Not now
          </Button>
          <Button variant="secondary" onClick={() => void answer(false)}>
            Leave it out
          </Button>
          <Button onClick={() => void answer(true)}>Add it</Button>
        </Buttons>
      </DialogContent>
    </Dialog>
  );
}

const told = new WeakSet<AccountService>();

const PROBLEMS: Record<Reason, [title: string, detail: string]> = {
  cancelled: ['You’re not signed in', 'You stopped at Google. Your progress is still in this browser.'],
  failed: [
    'Signing in didn’t work',
    'Something went wrong between Google and us. Your progress is still in this browser. Please try again.',
  ],
  'not-added': ['Google wasn’t added', 'Something went wrong between Google and us. Please try again.'],
  taken: [
    'This one has its own account',
    'This Google account belongs to another Gandrius account, so it can’t be added to yours.',
  ],
  'has-another': ['You already have one', 'Your account can only have one Google account.'],
  'too-long-ago': [
    'Google wasn’t added',
    'It’s been more than ten minutes since you signed in. Sign in again, and then add it.',
  ],
};

/** Going back in the browser repeats the last step at Google. That fails, although it had worked. */
function isStillTrue(problem: Reason, ways: Account['waysToSignIn']) {
  if (problem === 'cancelled' || problem === 'failed') return !ways.length;
  return problem !== 'not-added' || !ways.some(({ way }) => way === 'google');
}

function SignInProblem({ service }: { service: AccountService }) {
  const latest = useEffectEvent(useLatestAccount());
  const [title, detail] = PROBLEMS[service.problem ?? 'failed'];
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    const { problem } = service;
    if (!problem || told.has(service)) return;
    let isHere = true;
    const tell = (isProblem: boolean) => {
      if (!isHere) return; // The next page tells it.
      told.add(service);
      setOpen(isProblem);
    };
    latest().then(
      ({ waysToSignIn }) => tell(isStillTrue(problem, waysToSignIn)),
      () => tell(true),
    );
    return () => {
      isHere = false;
    };
  }, [service]);
  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogContent uninvited>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{detail}</DialogDescription>
        <Buttons>
          <Button onClick={() => setOpen(false)}>OK</Button>
        </Buttons>
      </DialogContent>
    </Dialog>
  );
}
