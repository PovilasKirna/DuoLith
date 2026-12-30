import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useRef, useState } from 'react';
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
import { Problem } from '@/ui/Problem';
import { Row, RowIcon, RowText } from '@/ui/Row';
import { TextLink } from '@/ui/TextLink';
import { GoogleButton, useSignIn } from './GoogleButton';
import { Passkeys, usePasskeys } from './Passkeys';
import { SignInAgain } from './SignInAgain';
import { arePasskeysOffered, SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

const NAMES: Record<string, string> = { google: 'Google', email: 'Email' };

/** Signing in for a guest. For others, their address, signing out and deleting. */
export function AccountSettings() {
  const service = useAccountService();
  const account = useAccount();
  const isSignedIn = account && account !== 'failed' && account.waysToSignIn.length > 0;
  const { passkeys, read } = usePasskeys(isSignedIn ? account.learner : null);
  if (!service || !account) return null;
  if (account === 'failed')
    return <p className="text-center text-muted">Your account can’t be shown without a connection.</p>;
  const ways = waysOffered(account);
  const canUsePasskeys = arePasskeysOffered(account, service);
  if (!account.waysToSignIn.length) {
    const all = canUsePasskeys ? [...ways, 'passkey'] : ways;
    return all.length ? (
      <Section>
        <Row>
          <RowIcon colour="bg-baltic">
            <Icon name="person" size={30} />
          </RowIcon>
          <RowText title="Keep your progress" detail="Sign in, and go on from any device" />
        </Row>
        <SignInButtons ways={all} returnTo="/settings" />
      </Section>
    ) : null;
  }
  const isOwn = (way: string) => account.waysToSignIn.some((each) => each.way === way);
  const own = ways.filter(isOwn);
  if (canUsePasskeys && passkeys?.length && passkeys !== 'failed') own.push('passkey');
  const missing = ways.find((way) => !isOwn(way));
  return (
    <Section>
      {account.waysToSignIn.map(({ way, address }) => (
        <Row key={way}>
          <RowIcon colour="bg-baltic">
            <Icon name="person" size={30} />
          </RowIcon>
          <RowText title={NAMES[way] ?? way} detail={address ?? 'Google didn’t confirm an address'} />
        </Row>
      ))}
      {account.learner && missing && (
        <AddWay key={missing} way={missing} learner={account.learner} own={own} />
      )}
      {account.learner && (
        <Passkeys
          learner={account.learner}
          own={own}
          passkeys={passkeys}
          canAdd={canUsePasskeys}
          onChange={read}
        />
      )}
      <SignOut />
      <DeleteAccount own={own} />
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

type AddWayProps = { way: string; learner: string; own: string[] };

/** Someone who loses their Google account or their address can still get in with the other one. */
function AddWay({ way, learner, own }: AddWayProps) {
  const service = useAccountService();
  const navigate = useNavigate();
  const google = useSignIn('/settings', learner);
  const button = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'ready' | 'busy' | 'sign-in-again' | 'failed'>('ready');
  async function add() {
    if (!service) return;
    setState('busy');
    try {
      const { hasJustSignedIn } = await service.read();
      if (!hasJustSignedIn) return setState('sign-in-again');
      setState('ready');
      if (way === 'google') google.signIn();
      else await navigate({ to: '/settings/email' });
    } catch {
      setState('failed');
    }
  }
  const isBusy = state === 'busy' || google.isBusy;
  const problem =
    state === 'failed' ? 'That didn’t work. Check your connection and try again.' : google.problem;
  return (
    <>
      {way === 'google' ? (
        <GoogleButton ref={button} problem={problem} isBusy={isBusy} signIn={() => void add()}>
          Add Google
        </GoogleButton>
      ) : (
        <>
          <Button ref={button} variant="secondary" disabled={isBusy} onClick={() => void add()}>
            <Icon name="mail" size={24} />
            Add your email
          </Button>
          {problem && <Problem>{problem}</Problem>}
        </>
      )}
      <Dialog open={state === 'sign-in-again'} onOpenChange={(open) => !open && setState('ready')}>
        <DialogContent uninvited returnTo={button}>
          <SignInAgain ways={own} to="add another way to sign in" />
        </DialogContent>
      </Dialog>
    </>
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
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={button} variant="secondary" disabled={state === 'busy'} onClick={() => void leave()}>
        Sign out
      </Button>
      {state === 'failed' && <Problem>There’s no connection right now, so you can’t sign out.</Problem>}
      <Dialog open={state === 'unsent'} onOpenChange={(open) => !open && stay()}>
        <DialogContent uninvited returnTo={button}>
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

/** @param own The ways of this account that work here. */
function DeleteAccount({ own }: { own: string[] }) {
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
          <SignInAgain ways={own} to="delete your account" />
        ) : (
          <>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              You’ll be signed out on every device, and your progress is put away. If you sign in again,
              everything is back.
            </DialogDescription>
            <p className="leading-snug text-muted">
              To have it erased for good, see{' '}
              <TextLink asChild>
                <Link to="/privacy">What we save</Link>
              </TextLink>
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
