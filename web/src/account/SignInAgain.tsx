import { Buttons } from '@/ui/Button';
import { DialogDescription, DialogTitle } from '@/ui/Dialog';
import { SignInButtons } from './SignInButtons';

/**
 * What a dialog says when the last sign-in is too long ago.
 * @param to What needs it.
 */
export function SignInAgain({ ways, to }: { ways: string[]; to: string }) {
  return (
    <>
      <DialogTitle>Is it you?</DialogTitle>
      <DialogDescription>
        {ways.length
          ? `Sign in again first. After that, you have ten minutes to ${to}.`
          : 'You have to sign in again first, and that isn’t possible right now. Please try again later.'}
      </DialogDescription>
      <Buttons>
        <SignInButtons ways={ways} returnTo="/settings" />
      </Buttons>
    </>
  );
}
