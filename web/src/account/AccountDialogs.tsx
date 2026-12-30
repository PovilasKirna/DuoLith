import { useEffect, useState, useSyncExternalStore } from 'react';
import { type AccountService, useAccountService } from '@/app/services';
import { Dialog, DialogTitle } from '@/layout/Dialog';
import { Button } from '@/ui/Button';
import { Problem } from './Problem';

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
    <Dialog
      isOpen={isAsked && !isLater}
      onClose={notNow}
      title={<DialogTitle>Add the progress from this browser?</DialogTitle>}
    >
      <p className="text-lg leading-snug text-muted">
        Someone learned here without signing in. If it was you, add it to your account. If not, leave it out.
        You can’t change this later.
      </p>
      {hasFailed && (
        <Problem>This browser has no space left to save your answer. Make some room and try again.</Problem>
      )}
      <Button onClick={() => void answer(true)}>Add it</Button>
      <Button tone="plain" onClick={() => void answer(false)}>
        Leave it out
      </Button>
      <button type="button" className="min-h-11 px-3 font-semibold text-pick-text" onClick={notNow}>
        Not now
      </button>
    </Dialog>
  );
}

const told = new WeakSet<AccountService>();

function SignInProblem({ service }: { service: AccountService }) {
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    if (!service.problem || told.has(service)) return;
    let isHere = true;
    const tell = (isProblem: boolean) => {
      if (!isHere) return; // The next page tells it.
      told.add(service);
      setOpen(isProblem);
    };
    // Going back in the browser repeats the last step at Google. That fails, although it had worked.
    service.read().then(
      ({ waysToSignIn }) => tell(!waysToSignIn.length),
      () => tell(true),
    );
    return () => {
      isHere = false;
    };
  }, [service]);
  const close = () => setOpen(false);
  return (
    <Dialog
      isOpen={isOpen}
      onClose={close}
      title={
        <DialogTitle>
          {service.problem === 'cancelled' ? 'You’re not signed in' : 'Signing in didn’t work'}
        </DialogTitle>
      }
    >
      <p className="text-lg leading-snug text-muted">
        {service.problem === 'cancelled'
          ? 'You stopped at Google. Your progress is still in this browser.'
          : 'Something went wrong between Google and us. Your progress is still in this browser. Please try again.'}
      </p>
      <Button onClick={close}>OK</Button>
    </Dialog>
  );
}
