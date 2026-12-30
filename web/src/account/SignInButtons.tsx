import { Link } from '@tanstack/react-router';
import type { Account, AccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { GoogleButton, useSignIn } from './GoogleButton';
import { PasskeyButton, usePasskey } from './PasskeyButton';

/** Where signing in brings the learner back to. */
export type ReturnTo = '/' | '/settings';

/**
 * The page that signing in opens first, and that goes on to this one. Someone with a passkey has nothing to hear there, so
 * they skip it.
 */
export const pageAfter = (page: ReturnTo) =>
  page === '/settings' ? '/signed-in?from=settings' : '/signed-in';

const WAYS = ['google', 'email'];

/** The ways to get an account that work here, as far as this app knows them. */
export const waysOffered = (account: Account | 'failed' | null): string[] =>
  account && account !== 'failed' ? WAYS.filter((way) => account.offered.includes(way)) : [];

/** Only for someone who has an account already, and in a browser that can do it. */
export const arePasskeysOffered = (account: Account, service: AccountService | null): boolean =>
  account.offered.includes('passkey') && !!service?.canUsePasskeys();

/**
 * Google and a passkey. While one of them is busy, the other has to wait, and only the last one says what went wrong.
 */
export function useWays(returnTo: ReturnTo) {
  const google = useSignIn(pageAfter(returnTo));
  const passkey = usePasskey(returnTo);
  const isBusy = google.isBusy || passkey.isBusy;
  const forget = () => {
    google.forget();
    passkey.forget();
  };
  const oneOf = <Way extends { signIn(): void }>(way: Way) => ({
    ...way,
    isBusy,
    signIn() {
      forget();
      way.signIn();
    },
  });
  return { isBusy, forget, google: oneOf(google), passkey: oneOf(passkey) };
}

export function SignInButtons({ ways, returnTo }: { ways: string[]; returnTo: ReturnTo }) {
  const { isBusy, google, passkey } = useWays(returnTo);
  const email = (
    <>
      <Icon name="mail" size={24} />
      Continue with email
    </>
  );
  return (
    <>
      {ways.includes('google') && <GoogleButton {...google} />}
      {ways.includes('email') &&
        // Google would open over the page that the link goes to.
        (isBusy ? (
          <Button disabled variant="secondary" className="px-3 text-center">
            {email}
          </Button>
        ) : (
          <Button asChild variant="secondary" className="px-3 text-center">
            <Link to="/sign-in" search={returnTo === '/settings' ? { from: 'settings' } : {}}>
              {email}
            </Link>
          </Button>
        ))}
      {ways.includes('passkey') && <PasskeyButton {...passkey} />}
    </>
  );
}
