import { Link } from '@tanstack/react-router';
import type { Account } from '@/app/services';
import { buttonClass } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { GoogleButton } from './GoogleButton';

/** Where signing in brings the learner back to. */
export type ReturnTo = '/' | '/settings';

const WAYS = ['google', 'email'];

/** The ways that work here, as far as this app knows them. */
export const waysOffered = (account: Account | 'failed' | null): string[] =>
  account && account !== 'failed' ? WAYS.filter((way) => account.offered.includes(way)) : [];

export function SignInButtons({ ways, returnTo }: { ways: string[]; returnTo: ReturnTo }) {
  return (
    <>
      {ways.includes('google') && <GoogleButton returnTo={returnTo} />}
      {ways.includes('email') && (
        <Link
          to="/sign-in"
          search={returnTo === '/settings' ? { from: 'settings' } : {}}
          className={buttonClass('plain', 'px-3 text-center')}
        >
          <Icon name="mail" size={24} />
          Continue with email
        </Link>
      )}
    </>
  );
}
