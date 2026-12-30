import { useNavigate } from '@tanstack/react-router';
import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import { useAccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { DigitsForm } from './DigitsForm';
import { type Attempt, NO_CONNECTION, StepPage, Title, useAttempt } from './emailCode';
import { whyNot } from './GoogleButton';
import { PasskeyButton, usePasskey } from './PasskeyButton';
import { pageAfter, type ReturnTo } from './SignInButtons';

const PROBLEMS = {
  locked: 'Too many wrong codes. Try again in an hour, or sign in with a passkey.',
  ended: 'That took too long. Go back and sign in again.',
};

type Props = { returnTo: ReturnTo; canUsePasskeys: boolean; onDone: () => void };

/** After Google or an emailed code, for an account that wants a code from an app too. */
export function SecondStep({ returnTo, canUsePasskeys, onDone }: Props) {
  const service = useAccountService();
  const navigate = useNavigate();
  const passkey = usePasskey(returnTo);
  const attempt = useAttempt();
  const [hasApp, setHasApp] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const isBusy = attempt.isBusy || passkey.isBusy;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the other kind of code has a field of its own.
  useEffect(() => input.current?.focus({ preventScroll: true }), [hasApp]);

  async function finish(code: string) {
    if (!service) return NO_CONNECTION;
    try {
      const result = await service.finishSignIn(code);
      if (result === 'wrong')
        return hasApp
          ? 'That’s not the code, or it was used before. Wait for the next one.'
          : 'That’s not one of your codes, or it was used before.';
      if (result !== 'signed-in') return PROBLEMS[result];
      onDone();
      service.open(pageAfter(returnTo));
      return null;
    } catch (error) {
      return whyNot(error, NO_CONNECTION);
    }
  }
  const form = {
    ...attempt,
    isBusy,
    run(work: () => Promise<string | null>) {
      passkey.forget();
      attempt.run(work);
    },
  };
  const back = () =>
    void navigate({
      to: '/sign-in',
      search: returnTo === '/settings' ? { from: 'settings' } : {},
      replace: true,
    });
  return (
    <StepPage canGoBack={!isBusy} onBack={back}>
      <Title
        detail={
          <span id={`${id}-where`}>
            {hasApp
              ? 'Type the six digits that your authenticator app shows now.'
              : 'Type one of the recovery codes that you saved. Each one works once.'}
          </span>
        }
      >
        One more step
      </Title>
      {hasApp ? (
        <DigitsForm
          {...form}
          inputRef={input}
          label="The six digits"
          describedBy={`${id}-where`}
          action="Sign in"
          onCheck={finish}
        />
      ) : (
        <RecoveryForm {...form} inputRef={input} onCheck={finish} />
      )}
      <Button
        variant="link"
        size="sm"
        className="self-center"
        disabled={isBusy}
        onClick={() => {
          attempt.forget();
          setHasApp(!hasApp);
        }}
      >
        {hasApp ? 'Use a recovery code' : 'Use the app'}
      </Button>
      {canUsePasskeys && (
        <PasskeyButton
          {...passkey}
          isBusy={isBusy}
          signIn={() => {
            attempt.forget();
            passkey.signIn();
          }}
        />
      )}
    </StepPage>
  );
}

type RecoveryProps = Attempt & {
  inputRef: RefObject<HTMLInputElement | null>;
  onCheck: (code: string) => Promise<string | null>;
};

function RecoveryForm({ inputRef, onCheck, problem, isBusy, run }: RecoveryProps) {
  const [code, setCode] = useState('');
  const id = useId();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (code.trim()) run(() => onCheck(code));
      }}
    >
      <label htmlFor={id} className="-mb-2 font-bold text-lg">
        Recovery code
      </label>
      <Input
        ref={inputRef}
        size="lg"
        id={id}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="go"
        value={code}
        aria-invalid={!!problem}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => setCode(event.target.value)}
      />
      {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      <Button type="submit" disabled={isBusy || !code.trim()}>
        Sign in
      </Button>
    </form>
  );
}
