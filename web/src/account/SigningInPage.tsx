import { Link, Navigate, useNavigate } from '@tanstack/react-router';
import { useRef } from 'react';
import { type Account, useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button, Buttons } from '@/ui/Button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/ui/Dialog';
import { Group, GroupButton, GroupIcon, GroupRow, GroupText } from '@/ui/Group';
import { Problem } from '@/ui/Problem';
import { TextLink } from '@/ui/TextLink';
import { StepPage } from './FormPage';
import { useSignIn } from './GoogleButton';
import { Passkeys, usePasskeys } from './Passkeys';
import { SignInAgain } from './SignInAgain';
import { arePasskeysOffered, waysOffered } from './SignInButtons';
import { Stays } from './Stays';
import { TwoSteps, useTwoSteps } from './TwoSteps';
import { useAccount } from './useAccount';
import { useIfJustSignedIn } from './useIfJustSignedIn';
import { useLeave } from './useLeave';

const TITLE = 'Signing in';
const NAMES: Record<string, string> = { google: 'Google', email: 'Email' };

/** The ways into an account, and the way out of it for good. */
export function SigningInPage({ onBack }: { onBack: () => void }) {
  const service = useAccountService();
  const account = useAccount();
  useTitle(TITLE);
  if (!service || account === 'failed')
    return (
      <StepPage title={TITLE} detail="Your account can’t be shown without a connection." onBack={onBack} />
    );
  if (!account) return <StepPage onBack={onBack} />;
  if (!account.learner || !account.waysToSignIn.length) return <Navigate to="/settings" replace />;
  return (
    <StepPage title={TITLE} detail="With two ways, you can still get in if you lose one." onBack={onBack}>
      <Ways
        account={account}
        learner={account.learner}
        canUsePasskeys={arePasskeysOffered(account, service)}
      />
    </StepPage>
  );
}

type WaysProps = { account: Account; learner: string; canUsePasskeys: boolean };

function Ways({ account, learner, canUsePasskeys }: WaysProps) {
  const twoSteps = useTwoSteps(account);
  const { passkeys, read } = usePasskeys(learner);
  const ways = waysOffered(account);
  const isOwn = (way: string) => account.waysToSignIn.some((each) => each.way === way);
  // For someone with a role in the admin panel, Google or a code alone doesn't show enough.
  const own = account.hasRole && !twoSteps.isOn ? [] : ways.filter(isOwn);
  if (canUsePasskeys && passkeys?.length && passkeys !== 'failed') own.push('passkey');
  const missing = ways.find((way) => !isOwn(way));
  return (
    <div className="flex flex-col gap-6">
      <Group title="Ways to sign in">
        {account.waysToSignIn.map(({ way, address }) => (
          <GroupRow key={way}>
            <GroupIcon name={way === 'email' ? 'mail' : 'person'} colour="bg-baltic" />
            <GroupText title={NAMES[way] ?? way} detail={address ?? 'Google didn’t confirm an address'} />
          </GroupRow>
        ))}
        {missing && <AddWay key={missing} way={missing} learner={learner} own={own} />}
        <Passkeys {...{ learner, own, passkeys }} canAdd={canUsePasskeys} onChange={read} />
      </Group>
      {account.offered.length > 0 && (
        <Group title="Extra safety">
          <TwoSteps {...twoSteps} learner={learner} own={own} />
        </Group>
      )}
      <DeleteAccount own={own} />
    </div>
  );
}

type AddWayProps = { way: string; learner: string; own: string[] };

/** Someone who loses their Google account or their address can still get in with the other one. */
function AddWay({ way, learner, own }: AddWayProps) {
  const navigate = useNavigate();
  const google = useSignIn('/settings/sign-in', learner);
  const button = useRef<HTMLButtonElement>(null);
  const change = useIfJustSignedIn(() =>
    way === 'google' ? google.signIn() : navigate({ to: '/settings/email' }),
  );
  const isBusy = change.isBusy || google.isBusy;
  const problem = change.problem ?? google.problem;
  return (
    <>
      <GroupButton ref={button} disabled={isBusy} onClick={change.start}>
        <GroupIcon name="plus" />
        {way === 'google' ? 'Add Google' : 'Add your email'}
      </GroupButton>
      {problem && <Problem>{problem}</Problem>}
      <Dialog open={change.mustSignIn} onOpenChange={(open) => !open && change.stop()}>
        <DialogContent uninvited returnTo={button}>
          <SignInAgain ways={own} to="add another way to sign in" />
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
