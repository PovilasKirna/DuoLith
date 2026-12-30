import { Link } from '@tanstack/react-router';
import { waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

const link = 'grid min-h-11 place-items-center px-3 font-semibold text-pick-text';

/** Under the buttons of the first page. */
export function WelcomeLinks() {
  const account = useAccount();
  const isGuest = account && account !== 'failed' && !account.waysToSignIn.length;
  return (
    <div className="-my-2 flex flex-wrap justify-center">
      {isGuest && waysOffered(account).length > 0 && (
        <Link to="/sign-in" className={link}>
          I have an account
        </Link>
      )}
      <Link to="/privacy" className={link}>
        What we save
      </Link>
    </div>
  );
}
