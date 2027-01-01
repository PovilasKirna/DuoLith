import { Link, useNavigate } from '@tanstack/react-router';
import { type ReactNode, useRef, useState } from 'react';
import { type LeaveOptions, type LeaveResult, useAccountService, useProgress } from '@/app/services';
import { useIsWide } from '@/layout/useMedia';
import { Button, Buttons } from '@/ui/Button';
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
import { Stays } from './Stays';
import { TwoSteps, useTwoSteps } from './TwoSteps';
import { useAccount } from './useAccount';
import { useIfJustSignedIn } from './useIfJustSignedIn';

const NAMES: Record<string, string> = { google: 'Google', email: 'Email' };

/** Signing in for a guest. For others, their address, signing out and deleting. */
export function AccountSettings() {
  const service = useAccountService();
  const account = useAccount();
  const wide = useIsWide();
  const twoSteps = useTwoSteps(account);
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
  // For someone with a role in the admin panel, Google or a code alone doesn't show enough.
  const own = account.hasRole && !twoSteps.isOn ? [] : ways.filter(isOwn);
  if (canUsePasskeys && passkeys?.length && passkeys !== 'failed') own.push('passkey');
  const missing = ways.find((way) => !isOwn(way));
  return (
    <Section>
      {account.hasRole && !wide && (
        <Row asChild variant="button">
          <Link to="/admin">
            <RowIcon colour="bg-level-5">
              <Icon name="key" size={30} />
            </RowIcon>
            <RowText title="Admin" detail="Check the lines and their sound" />
          </Link>
        </Row>
      )}
      <Row asChild variant="button">
        <Link to="/settings/notifications">
          <RowIcon colour="bg-level-4">
            <Icon name="mail" size={30} />
          </RowIcon>
          <RowText title="Notifications" detail="Emails to keep you going" />
        </Link>
      </Row>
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
      {account.learner && account.offered.length > 0 && (
        <TwoSteps {...twoSteps} learner={account.learner} own={own} />
      )}
      <SignOut />
      <DeleteAccount own={own} />
    </Section>
  );
}

function Section({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Account" className="flex flex-col gap-4">
      {children}
    </section>
  );
}

type AddWayProps = { way: string; learner: string; own: string[] };

/** Someone who loses their Google account or their address can still get in with the other one. */
function AddWay({ way, learner, own }: AddWayProps) {
  const navigate = useNavigate();
  const google = useSignIn('/settings', learner);
  const button = useRef<HTMLButtonElement>(null);
  const change = useIfJustSignedIn(() =>
    way === 'google' ? google.signIn() : navigate({ to: '/settings/email' }),
  );
  const isBusy = change.isBusy || google.isBusy;
  const problem = change.problem ?? google.problem;
  return (
    <>
      {way === 'google' ? (
        <GoogleButton ref={button} problem={problem} isBusy={isBusy} signIn={change.start}>
          Add Google
        </GoogleButton>
      ) : (
        <>
          <Button ref={button} variant="secondary" disabled={isBusy} onClick={change.start}>
            <Icon name="mail" size={24} />
            Add your email
          </Button>
          {problem && <Problem>{problem}</Problem>}
        </>
      )}
      <Dialog open={change.mustSignIn} onOpenChange={(open) => !open && change.stop()}>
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
  const [state, setState] = useState<'ready' | 'busy' | Exclude<LeaveResult, 'done' | 'gone'>>('ready');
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
          <Buttons>
            <Button variant="secondary" onClick={() => void leave({ isForced: true })}>
              Sign out anyway
            </Button>
            <Button onClick={stay}>Stay signed in</Button>
          </Buttons>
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
        <Button variant="link" className="text-wrong-ink">
          Delete account
        </Button>
      </DialogTrigger>
      <DialogContent>
        {state === 'sign-in-again' ? (
          <SignInAgain ways={own} to="delete your account" />
        ) : state === 'last-admin' ? (
          <Stays title="You’re the only admin">
            Without you, nobody could look after the course. Make someone else an admin first.
          </Stays>
        ) : (
          <>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              You’ll be signed out on every device, and your progress is put away. If you sign in again,
              everything is back.
            </DialogDescription>
            <p className="leading-snug text-muted">
              To have it erased for good, see{' '}
              <TextLink asChild className="whitespace-nowrap">
                <Link to="/privacy">What we save</Link>
              </TextLink>
              .
            </p>
            <Buttons>
              {state === 'failed' && (
                <Problem>That didn’t work. Check your connection and try again.</Problem>
              )}
              <Button
                variant="destructive"
                disabled={state === 'busy'}
                onClick={() => void leave({ isDeleting: true })}
              >
                Delete account
              </Button>
              <DialogClose asChild>
                <Button>Keep my account</Button>
              </DialogClose>
            </Buttons>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
