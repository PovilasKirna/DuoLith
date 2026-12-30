import { Link } from '@tanstack/react-router';
import { useSignIn } from './GoogleButton';
import { Problem } from './Problem';
import { useAccount } from './useAccount';

const link = 'grid min-h-11 place-items-center px-3 font-semibold text-pick-text';

/** Under the buttons of the first page. */
export function WelcomeLinks() {
  const account = useAccount();
  const { failed, isBusy, signIn } = useSignIn('/');
  const canSignIn =
    account && account !== 'failed' && !account.waysToSignIn.length && account.offered.includes('google');
  return (
    <>
      <div className="-my-2 flex flex-wrap justify-center">
        {canSignIn && (
          <button type="button" className={link} disabled={isBusy} onClick={signIn}>
            I have an account
          </button>
        )}
        <Link to="/privacy" className={link}>
          What we save
        </Link>
      </div>
      {failed && <Problem>There’s no connection right now, so you can’t sign in.</Problem>}
    </>
  );
}
