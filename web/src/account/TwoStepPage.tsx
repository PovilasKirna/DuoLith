import { Navigate } from '@tanstack/react-router';
import { useState } from 'react';
import { type NewAuthenticator, useAccountService, useProgress } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Problem } from '@/ui/Problem';
import { QrCode } from '@/ui/QrCode';
import { CopyButton } from './CopyButton';
import { DigitsPage, NO_CONNECTION, StepPage, useAttempt } from './FormPage';
import { useAccount, useRefreshAccount } from './useAccount';

const TOO_LATE = 'It’s been more than ten minutes since you signed in. Go back and sign in again first.';

type Props = { onDone: () => void };

/** Someone who is signed in lets an authenticator app protect their account. */
export function TwoStepPage({ onDone }: Props) {
  const service = useAccountService();
  const account = useAccount();
  const here = useProgress().progress.learner;
  const [startedFor, setStartedFor] = useState<string | null>(null);
  useTitle('Two-step sign-in');
  const hasWays = account !== 'failed' && !!account?.waysToSignIn.length;
  // Another tab can sign out or change accounts. The key and the codes mustn't stay on the screen then.
  if (startedFor && !(startedFor === here && (hasWays || account === 'failed'))) setStartedFor(null);
  const isOwner = hasWays && !account.hasTwoSteps;
  // Coming back from the app reads the account again. It's on by then, but the recovery codes are still to be saved.
  const learner = startedFor ?? (isOwner ? account.learner : null);
  if (service && learner)
    return <Steps key={learner} learner={learner} onStart={() => setStartedFor(learner)} onDone={onDone} />;
  if (!service || account === 'failed')
    return (
      <StepPage
        title="Two-step sign-in"
        detail="There’s no connection right now, so you can’t switch it on."
        onBack={onDone}
      />
    );
  if (!account) return <StepPage onBack={onDone} />;
  return <Navigate to="/settings" replace />;
}

function Steps({ learner, onStart, onDone }: Props & { learner: string; onStart: () => void }) {
  const service = useAccountService();
  const refresh = useRefreshAccount();
  const attempt = useAttempt();
  const [app, setApp] = useState<Exclude<NewAuthenticator, string> | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);

  async function start() {
    if (!service) return NO_CONNECTION;
    try {
      const made = await service.startTwoSteps(learner);
      if (made === 'too-long-ago') return TOO_LATE;
      if (made === 'signed-out') service.open('/settings');
      else {
        onStart();
        setApp(made);
      }
      return null;
    } catch {
      return NO_CONNECTION;
    }
  }

  async function switchOn(digits: string) {
    if (!service || !app) return NO_CONNECTION;
    try {
      const result = await service.switchOnTwoSteps(learner, app.secret, digits);
      if (result === 'too-long-ago') return TOO_LATE;
      if (result === 'wrong') return 'That’s not the code. Check that the app shows the one for Gandrius.';
      if (result === 'replaced') {
        setApp(null);
        return 'You started again in another tab, so the key that was here stopped working. Go on there, or start again here.';
      }
      if (result === 'signed-out') service.open('/settings');
      else {
        setCodes(result.recoveryCodes);
        void refresh();
      }
      return null;
    } catch {
      return NO_CONNECTION;
    }
  }

  if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />;
  if (app)
    return (
      <DigitsPage
        attempt={attempt}
        title="Add Gandrius to your app"
        detail="Scan this with the app. If the app is on this device, open it from here or copy the key into it."
        action="Switch it on"
        onBack={onDone}
        onCheck={switchOn}
      >
        <QrCode text={app.uri} label="QR code for your authenticator app" className="mx-auto w-52" />
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Button asChild variant="secondary" size="sm">
            <a href={app.uri}>Open the app</a>
          </Button>
          <CopyButton text={app.secret} copied="Copied. In the app, add an account with a key and paste it.">
            Copy the key
          </CopyButton>
          <b className="col-span-2 select-all text-balance text-center font-mono wrap-anywhere">
            {app.secret.match(/.{1,4}/g)?.join(' ')}
          </b>
        </div>
        <p className="text-balance text-center text-lg leading-snug">
          Then type the six digits that the app shows for Gandrius.
        </p>
      </DigitsPage>
    );
  const { problem, isBusy, run } = attempt;
  return (
    <StepPage
      title="Two-step sign-in"
      detail="After Google or a code from an email, we also ask for six digits from an app on your phone. A passkey is enough by itself."
      {...{ isBusy, onBack: onDone }}
      footer={
        <>
          {problem && <Problem>{problem}</Problem>}
          <Button disabled={isBusy} onClick={() => run(start)}>
            Set it up
          </Button>
        </>
      }
    >
      <p className="text-balance text-center leading-snug">
        You need an authenticator app, such as Google Authenticator or 1Password. You also get recovery codes.{' '}
        <b>If you lose the app, the codes and every passkey, nobody can let you back in.</b>
      </p>
    </StepPage>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = codes.join('\n');
  const file = `Recovery codes for Gandrius. Each one works once.\n\n${text}\n`;
  return (
    <StepPage
      title="Save your recovery codes"
      detail="Two-step sign-in is on. If you lose the app, each of these lets you in once. We can’t show them again."
      footer={<Button onClick={onDone}>I’ve saved them</Button>}
    >
      {/* Two columns, or one when the letters are so large that a code needs all the room. */}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(11ch,40%)),1fr))] gap-2 rounded-3xl border-2 border-line px-2 py-4 text-center font-mono text-lg">
        {codes.map((code) => (
          <li key={code} className="wrap-anywhere">
            {code}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Button asChild variant="secondary" size="sm">
          <a
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(file)}`}
            download="gandrius-recovery-codes.txt"
          >
            Save as a file
          </a>
        </Button>
        <CopyButton text={text} copied="Copied. Now paste them somewhere safe.">
          Copy them
        </CopyButton>
      </div>
    </StepPage>
  );
}
