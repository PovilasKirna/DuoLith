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
import { GroupButton, GroupIcon, GroupRow, GroupText } from '@/ui/Group';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { NO_CONNECTION, useAttempt } from './FormPage';
import { SignInAgain } from './SignInAgain';
import { Stays } from './Stays';
import { useRefreshAccount } from './useAccount';
import { useIfJustSignedIn } from './useIfJustSignedIn';

/** Whether someone has two steps, and what to call after switching them off. */
export function useTwoSteps(account: Account | 'failed' | null) {
  const refresh = useRefreshAccount();
  const [last, setLast] = useState(account);
  // Until the account is read again. Another tab can switch it on by then.
  const [isSwitchedOff, setSwitchedOff] = useState(false);
  if (last !== account) {
    setLast(account);
    setSwitchedOff(false);
  }
  const isOn = !!account && account !== 'failed' && account.hasTwoSteps && !isSwitchedOff;
  function onSwitchOff() {
    setSwitchedOff(true);
    void refresh();
  }
  return { isOn, onSwitchOff };
}

type Props = {
  isOn: boolean;
  learner: string;
  /** How they can show again who they are. */
  own: string[];
  onSwitchOff: () => void;
};

/** On the page about signing in: whether Google or an emailed code is enough. */
export function TwoSteps({ isOn, learner, own, onSwitchOff }: Props) {
  return isOn ? <SwitchOff {...{ learner, own, onSwitchOff }} /> : <SwitchOn own={own} />;
}

function SwitchOn({ own }: Pick<Props, 'own'>) {
  const navigate = useNavigate();
  const button = useRef<HTMLButtonElement>(null);
  const change = useIfJustSignedIn(() => navigate({ to: '/settings/two-step' }));
  return (
    <>
      <GroupButton ref={button} disabled={change.isBusy} onClick={change.start}>
        <GroupIcon name="plus" />
        Add an authenticator
      </GroupButton>
      {change.problem && <Problem>{change.problem}</Problem>}
      <Dialog open={change.mustSignIn} onOpenChange={(open) => !open && change.stop()}>
        <DialogContent uninvited returnTo={button}>
          <SignInAgain ways={own} to="add an authenticator app" />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SwitchOff({ learner, own, onSwitchOff }: Omit<Props, 'isOn'>) {
  const service = useAccountService();
  const button = useRef<HTMLButtonElement>(null);
  const { problem, isBusy, run, forget } = useAttempt();
  const [why, setWhy] = useState<'too-long-ago' | 'last-key' | null>(null);
  const switchOff = () =>
    run(async () => {
      if (!service) return NO_CONNECTION;
      try {
        const result = await service.switchOffTwoSteps(learner);
        if (result === 'off') onSwitchOff();
        else if (result === 'signed-out') service.open('/settings');
        else setWhy(result);
        return null;
      } catch {
        return NO_CONNECTION;
      }
    });
  function close(open: boolean) {
    if (open) return;
    forget();
    setWhy(null);
  }
  return (
    <GroupRow>
      <GroupIcon name="lock" colour="bg-level-2" />
      <GroupText title="Two-step sign-in" detail="On, with an authenticator app" />
      <Dialog onOpenChange={close}>
        <DialogTrigger asChild>
          <Button ref={button} variant="ghost" size="icon" aria-label="Switch off two-step sign-in">
            <Icon name="x" weight={3} />
          </Button>
        </DialogTrigger>
        {/* Once it's off, the button is gone too, and the focus goes to the page. */}
        <DialogContent uninvited returnTo={button}>
          {why === 'too-long-ago' ? (
            <SignInAgain ways={own} to="switch it off" />
          ) : why === 'last-key' ? (
            <Stays title="This is your only key">
              You can use the admin panel, and that needs a passkey or an authenticator app. Add a passkey
              first. Then you can switch this off.
            </Stays>
          ) : (
            <>
              <DialogTitle>Switch off two-step sign-in?</DialogTitle>
              <DialogDescription>
                Then Google or a code from an email is enough. Your recovery codes stop working, and every
                other browser is signed out. Switching it on again gives you new ones.
              </DialogDescription>
              <Buttons>
                {problem && <Problem>{problem}</Problem>}
                <Button variant="destructive" disabled={isBusy} onClick={switchOff}>
                  Switch it off
                </Button>
                <DialogClose asChild>
                  <Button>Keep it on</Button>
                </DialogClose>
              </Buttons>
            </>
          )}
        </DialogContent>
      </Dialog>
    </GroupRow>
  );
}
