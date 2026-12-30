import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useAccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { DigitsPage, FieldPage, NO_CONNECTION, useAttempt } from './FormPage';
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
  const [recoveryCode, setRecoveryCode] = useState('');
  const isBusy = attempt.isBusy || passkey.isBusy;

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
  const either = {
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
  const page = {
    title: 'One more step',
    action: 'Sign in',
    attempt: either,
    onBack: back,
    more: (
      <>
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
      </>
    ),
  };
  if (hasApp)
    return (
      <DigitsPage
        {...page}
        detail="Type the six digits that your authenticator app shows now."
        onCheck={finish}
      />
    );
  return (
    <FieldPage
      {...page}
      detail="Type one of the recovery codes that you saved. Each one works once."
      label="Recovery code"
      isFirst
      value={recoveryCode}
      onType={setRecoveryCode}
      onSend={finish}
      input={{ autoComplete: 'off', autoCapitalize: 'characters', enterKeyHint: 'go' }}
    />
  );
}
