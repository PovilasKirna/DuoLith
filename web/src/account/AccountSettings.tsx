import { Link } from '@tanstack/react-router';
import { useRef } from 'react';
import { useAccountService } from '@/app/services';
import { useIsWide } from '@/layout/useMedia';
import { Button, Buttons } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { Group, GroupArrow, GroupButton, GroupIcon, GroupRow, GroupText } from '@/ui/Group';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { Row, RowIcon, RowText } from '@/ui/Row';
import { arePasskeysOffered, SignInButtons, waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';
import { useLeave } from './useLeave';

/** Signing in for a guest. For others, the way to everything about their account. */
export function AccountSettings() {
  const service = useAccountService();
  const account = useAccount();
  const wide = useIsWide();
  if (!service || !account) return null;
  if (account === 'failed')
    return <p className="text-center text-muted">Your account can’t be shown without a connection.</p>;
  if (!account.waysToSignIn.length) {
    const ways = waysOffered(account);
    if (arePasskeysOffered(account, service)) ways.push('passkey');
    return ways.length ? (
      <section aria-label="Account" className="flex flex-col gap-4">
        <Row>
          <RowIcon colour="bg-baltic">
            <Icon name="person" size={30} />
          </RowIcon>
          <RowText title="Keep your progress" detail="Sign in, and go on from any device" />
        </Row>
        <SignInButtons ways={ways} returnTo="/settings" />
      </section>
    ) : null;
  }
  const address = account.waysToSignIn.find((way) => way.address)?.address;
  return (
    <Group title="Account">
      <GroupRow asChild>
        <Link to="/settings/sign-in">
          <GroupIcon name="key" colour="bg-baltic" />
          <GroupText title="Signing in" detail={address} />
          <GroupArrow />
        </Link>
      </GroupRow>
      <GroupRow asChild>
        <Link to="/settings/notifications">
          <GroupIcon name="mail" colour="bg-level-1" />
          <GroupText title="Notifications" detail="Emails to keep you going" />
          <GroupArrow />
        </Link>
      </GroupRow>
      {account.hasRole && !wide && (
        <GroupRow asChild>
          <Link to="/admin">
            <GroupIcon name="sliders" colour="bg-level-5" />
            <GroupText title="Admin" detail="Check the lines and their sound" />
            <GroupArrow />
          </Link>
        </GroupRow>
      )}
      <SignOut />
    </Group>
  );
}

function SignOut() {
  const { state, leave, stay } = useLeave();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <GroupButton ref={button} disabled={state === 'busy'} onClick={() => void leave()}>
        <GroupIcon name="forward" colour="bg-level-7" />
        Sign out
      </GroupButton>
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
