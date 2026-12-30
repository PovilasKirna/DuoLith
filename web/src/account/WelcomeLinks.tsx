import { Link } from '@tanstack/react-router';
import { Button } from '@/ui/Button';
import { waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

/** Under the buttons of the first page. */
export function WelcomeLinks() {
  const account = useAccount();
  const isGuest = account && account !== 'failed' && !account.waysToSignIn.length;
  return (
    <div className="flex flex-wrap justify-center gap-x-4 *:w-auto *:max-w-full">
      {isGuest && waysOffered(account).length > 0 && (
        <Button asChild variant="link">
          <Link to="/sign-in">Sign in</Link>
        </Button>
      )}
      <Button asChild variant="link">
        <Link to="/privacy">What we save</Link>
      </Button>
    </div>
  );
}
