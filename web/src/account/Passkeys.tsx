import { useCallback, useEffect, useRef, useState } from 'react';
import { type Passkey, useAccountService } from '@/app/services';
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
import { NO_CONNECTION, useAttempt } from './emailCode';
import { SignInAgain } from './SignInAgain';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Null while they're loading, and for a guest. */
export function usePasskeys(learner: string | null) {
  const service = useAccountService();
  const [found, setFound] = useState<{ of: string; passkeys: Passkey[] | 'failed' } | null>(null);
  const read = useCallback(async () => {
    if (!service || !learner) return;
    const passkeys = await service.passkeys().catch(() => 'failed' as const);
    setFound({ of: learner, passkeys });
  }, [service, learner]);
  useEffect(() => void read(), [read]);
  return { passkeys: found && found.of === learner ? found.passkeys : null, read };
}

type Props = {
  learner: string;
  /** How they can show again who they are. */
  own: string[];
  passkeys: Passkey[] | 'failed' | null;
  /** Whether this browser can make one. */
  canAdd: boolean;
  onChange: () => Promise<void>;
};

export function Passkeys({ learner, own, passkeys, canAdd, onChange }: Props) {
  if (passkeys === 'failed')
    return <p className="text-center text-muted">Your passkeys can’t be shown without a connection.</p>;
  return (
    <>
      {passkeys?.map((passkey) => (
        <PasskeyRow key={passkey.id} {...{ passkey, learner, own, onChange }} />
      ))}
      {canAdd && passkeys && <AddPasskey {...{ learner, own, onChange }} />}
    </>
  );
}

type RowProps = Pick<Props, 'learner' | 'own' | 'onChange'> & { passkey: Passkey };

function PasskeyRow({ passkey, learner, own, onChange }: RowProps) {
  const service = useAccountService();
  const button = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<'ready' | 'busy' | 'sign-in-again' | 'failed'>('ready');
  async function remove() {
    if (!service) return;
    setState('busy');
    try {
      const result = await service.removePasskey(learner, passkey.id);
      if (result === 'too-long-ago') return setState('sign-in-again');
      if (result === 'signed-out') return service.open('/settings');
      await onChange();
    } catch {
      setState('failed');
    }
  }
  return (
    <Row>
      <RowIcon colour="bg-baltic">
        <Icon name="key" size={30} />
      </RowIcon>
      <RowText title={passkey.name} detail={`Passkey, ${day.format(new Date(passkey.createdAt))}`} />
      <Dialog onOpenChange={(open) => !open && setState('ready')}>
        <DialogTrigger asChild>
          <Button ref={button} variant="ghost" size="icon" aria-label={`Remove the passkey: ${passkey.name}`}>
            <Icon name="x" weight={3} />
          </Button>
        </DialogTrigger>
        {/* Once it's removed, the button is gone too, and the focus goes to the page. */}
        <DialogContent uninvited returnTo={button}>
          {state === 'sign-in-again' ? (
            <SignInAgain ways={own} to="remove a passkey" />
          ) : (
            <>
              <DialogTitle>Remove this passkey?</DialogTitle>
              <DialogDescription>
                It can’t sign in to your account any more, and every other browser is signed out. Your phone
                or computer may still show it, so delete it there too.
              </DialogDescription>
              <DialogClose asChild>
                <Button variant="secondary">Keep it</Button>
              </DialogClose>
              <Button variant="destructive" disabled={state === 'busy'} onClick={() => void remove()}>
                Remove it
              </Button>
              {state === 'failed' && <Problem>{NO_CONNECTION}</Problem>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Row>
  );
}

const PROBLEMS = {
  cancelled: 'No passkey was added.',
  'already-there': 'This device already has a passkey for your account.',
  refused: 'That didn’t work. Please try again.',
  ended: 'That took too long. Please try again.',
  'too-many': 'You have 20 passkeys, and that’s the most. Remove one first.',
};

function AddPasskey({ learner, own, onChange }: Pick<Props, 'learner' | 'own' | 'onChange'>) {
  const service = useAccountService();
  const button = useRef<HTMLButtonElement>(null);
  const { problem, isBusy, run } = useAttempt();
  const [mustSignIn, setMustSignIn] = useState(false);
  const add = () =>
    run(async () => {
      if (!service) return NO_CONNECTION;
      try {
        const result = await service.addPasskey(learner);
        if (result === 'added') await onChange();
        else if (result === 'too-long-ago') setMustSignIn(true);
        else if (result === 'signed-out') service.open('/settings');
        else return PROBLEMS[result];
        return null;
      } catch {
        return NO_CONNECTION;
      }
    });
  return (
    <>
      <Button ref={button} variant="secondary" disabled={isBusy} onClick={add}>
        <Icon name="key" size={24} />
        Add a passkey
      </Button>
      {problem && <Problem>{problem}</Problem>}
      <Dialog open={mustSignIn} onOpenChange={setMustSignIn}>
        <DialogContent uninvited returnTo={button}>
          <SignInAgain ways={own} to="add a passkey" />
        </DialogContent>
      </Dialog>
    </>
  );
}
