import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { type Account, useAccountService } from '@/app/services';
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
import { NO_CONNECTION, useAttempt } from './FormPage';
import { SignInAgain } from './SignInAgain';
import { useIfJustSignedIn } from './useIfJustSignedIn';

type Props = {
  account: Account;
  learner: string;
  /** How they can show again who they are. */
  own: string[];
};

/** In the settings: whether Google or an emailed code is enough. */
export function TwoSteps({ account, learner, own }: Props) {
  const [last, setLast] = useState(account);
  // Until the account is read again. Another tab can switch it on by then.
  const [isSwitchedOff, setSwitchedOff] = useState(false);
  if (last !== account) {
    setLast(account);
    setSwitchedOff(false);
  }
  return account.hasTwoSteps && !isSwitchedOff ? (
    <SwitchOff {...{ learner, own }} onDone={() => setSwitchedOff(true)} />
  ) : (
    <SwitchOn own={own} />
  );
}

function SwitchOn({ own }: Pick<Props, 'own'>) {
  const navigate = useNavigate();
  const button = useRef<HTMLButtonElement>(null);
  const change = useIfJustSignedIn(() => navigate({ to: '/settings/two-step' }));
  return (
    <>
      <Button ref={button} variant="secondary" disabled={change.isBusy} onClick={change.start}>
        <Icon name="lock" size={24} />
        Add an authenticator
      </Button>
      {change.problem && <Problem>{change.problem}</Problem>}
      <Dialog open={change.mustSignIn} onOpenChange={(open) => !open && change.stop()}>
        <DialogContent uninvited returnTo={button}>
          <SignInAgain ways={own} to="add an authenticator app" />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SwitchOff({ learner, own, onDone }: Omit<Props, 'account'> & { onDone: () => void }) {
  const service = useAccountService();
  const button = useRef<HTMLButtonElement>(null);
  const { problem, isBusy, run, forget } = useAttempt();
  const [mustSignIn, setMustSignIn] = useState(false);
  const switchOff = () =>
    run(async () => {
      if (!service) return NO_CONNECTION;
      try {
        const result = await service.switchOffTwoSteps(learner);
        if (result === 'too-long-ago') setMustSignIn(true);
        else if (result === 'signed-out') service.open('/settings');
        else onDone();
        return null;
      } catch {
        return NO_CONNECTION;
      }
    });
  function close(open: boolean) {
    if (open) return;
    forget();
    setMustSignIn(false);
  }
  return (
    <Row>
      <RowIcon colour="bg-baltic">
        <Icon name="lock" size={30} />
      </RowIcon>
      <RowText title="Two-step sign-in" detail="On. For new recovery codes, switch it off and on again." />
      <Dialog onOpenChange={close}>
        <DialogTrigger asChild>
          <Button ref={button} variant="ghost" size="icon" aria-label="Switch off two-step sign-in">
            <Icon name="x" weight={3} />
          </Button>
        </DialogTrigger>
        {/* Once it's off, the button is gone too, and the focus goes to the page. */}
        <DialogContent uninvited returnTo={button}>
          {mustSignIn ? (
            <SignInAgain ways={own} to="switch it off" />
          ) : (
            <>
              <DialogTitle>Switch off two-step sign-in?</DialogTitle>
              <DialogDescription>
                Then Google or a code from an email is enough. Your recovery codes stop working, and every
                other browser is signed out.
              </DialogDescription>
              <Buttons>
                <DialogClose asChild>
                  <Button variant="secondary">Keep it on</Button>
                </DialogClose>
                <Button variant="destructive" disabled={isBusy} onClick={switchOff}>
                  Switch it off
                </Button>
                {problem && <Problem>{problem}</Problem>}
              </Buttons>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Row>
  );
}
