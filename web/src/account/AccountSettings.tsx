import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { type LeaveOptions, useAccountService, useProgress } from '@/app/services';
import { Button } from '@/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/ui/Dialog';
import { Icon } from '@/ui/Icon';
import { RowIcon, RowText, rowClass } from '@/ui/Row';
import { Problem } from './Problem';
import { SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

/** Signing in for a guest. For others, their address, signing out and deleting. */
export function AccountSettings() {
  const service = useAccountService();
  const account = useAccount();
  if (!service || !account) return null;
  if (account === 'failed')
    return <p className="text-center text-muted">Your account can’t be shown without a connection.</p>;
  const ways = waysOffered(account);
  if (!account.waysToSignIn.length)
    return ways.length ? (
      <Section>
        <div className={rowClass}>
          <RowIcon colour="bg-baltic">
            <Icon name="person" size={30} />
          </RowIcon>
          <RowText title="Keep your progress" detail="Sign in, and go on from any device" />
        </div>
        <SignInButtons ways={ways} returnTo="/settings" />
      </Section>
    ) : null;
  return (
    <Section>
      {account.waysToSignIn.map(({ way, address }) => (
        <div key={way} className={rowClass}>
          <RowIcon colour="bg-baltic">
            <Icon name="person" size={30} />
          </RowIcon>
          <RowText
            title={way === 'google' ? 'Signed in with Google' : 'Signed in with email'}
            detail={address ?? 'Google didn’t confirm an address'}
          />
        </div>
      ))}
      <SignOut />
      <DeleteAccount ways={ways.filter((way) => account.waysToSignIn.some((own) => own.way === way))} />
    </Section>
  );
}

function Section({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Account" className="flex flex-col gap-3">
      {children}
    </section>
  );
}

function useLeave() {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const navigate = useNavigate();
  const [state, setState] = useState<'ready' | 'busy' | 'unsent' | 'sign-in-again' | 'failed'>('ready');
  async function leave(options?: Omit<LeaveOptions, 'learner'>) {
    if (!service || !learner) return;
    setState('busy');
    const result = await service.leave({ learner, ...options });
    if (result === 'done' || result === 'gone') await navigate({ to: '/' });
    else setState(result);
  }
  return { state, leave, stay: () => setState('ready') };
}

function SignOut() {
  const { state, leave, stay } = useLeave();
  return (
    <>
      <Button variant="secondary" disabled={state === 'busy'} onClick={() => void leave()}>
        Sign out
      </Button>
      {state === 'failed' && <Problem>There’s no connection right now, so you can’t sign out.</Problem>}
      <Dialog open={state === 'unsent'} onOpenChange={(open) => !open && stay()}>
        <DialogContent uninvited>
          <DialogTitle>Your last answers aren’t saved yet</DialogTitle>
          <DialogDescription>We can’t save them right now. If you sign out, they’re lost.</DialogDescription>
          <Button onClick={stay}>Stay signed in</Button>
          <Button variant="secondary" onClick={() => void leave({ isForced: true })}>
            Sign out anyway
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** @param ways Those of this account that work here. */
function DeleteAccount({ ways }: { ways: string[] }) {
  const { state, leave, stay } = useLeave();
  return (
    <Dialog onOpenChange={(open) => !open && stay()}>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" className="self-center text-wrong-ink">
          Delete account
        </Button>
      </DialogTrigger>
      <DialogContent>
        {state === 'sign-in-again' ? (
          <>
            <DialogTitle>Is it you?</DialogTitle>
            <DialogDescription>
              {ways.length
                ? 'Sign in again first. After that, you have ten minutes to delete your account.'
                : 'You have to sign in again first, and that isn’t possible right now. Please try again later.'}
            </DialogDescription>
            <SignInButtons ways={ways} returnTo="/settings" />
          </>
        ) : (
          <>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              You’ll be signed out on every device, and your progress is put away. If you sign in again,
              everything is back.
            </DialogDescription>
            <p className="leading-snug text-muted">
              To have it erased for good, see{' '}
              <Link to="/privacy" className="font-semibold text-pick-text underline">
                What we save
              </Link>
              .
            </p>
            <DialogClose asChild>
              <Button variant="secondary">Keep my account</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={state === 'busy'}
              onClick={() => void leave({ isDeleting: true })}
            >
              Delete account
            </Button>
            {state === 'failed' && <Problem>That didn’t work. Check your connection and try again.</Problem>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
