import { Link } from '@tanstack/react-router';
import { Button } from '@/ui/Button';
import { waysOffered } from './SignInButtons';
import { useAccount } from './useAccount';

/** Under the buttons of the first page. */
export function WelcomeLinks() {
  const account = useAccount();
  const isGuest = account && account !== 'failed' && !account.waysToSignIn.length;
  return (
    <div className="-my-2 flex flex-wrap justify-center">
      {isGuest && waysOffered(account).length > 0 && (
        <Button asChild variant="link" size="sm">
          <Link to="/sign-in">I have an account</Link>
        </Button>
      )}
      <Button asChild variant="link" size="sm">
        <Link to="/privacy">What we save</Link>
      </Button>
    </div>
  );
}
