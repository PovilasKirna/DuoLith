import { Buttons } from '@/ui/Button';
import { DialogDescription, DialogTitle } from '@/ui/Dialog';
import type { ReturnTo } from './returnTo';
import { SignInButtons } from './SignInButtons';

type Props = {
  ways: string[];
  to: string;
  returnTo?: ReturnTo;
};

/**
 * What a dialog says when the last sign-in is too long ago.
 * @param to What needs it.
 */
export function SignInAgain({ ways, to, returnTo = '/settings/sign-in' }: Props) {
  return (
    <>
      <DialogTitle>Is it you?</DialogTitle>
      <DialogDescription>
        {ways.length
          ? `Sign in again first. After that, you have ten minutes to ${to}.`
          : 'You have to sign in again first, and that isn’t possible right now. Please try again later.'}
      </DialogDescription>
      <Buttons>
        <SignInButtons ways={ways} returnTo={returnTo} />
      </Buttons>
    </>
  );
}
