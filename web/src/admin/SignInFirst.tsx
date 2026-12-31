import { useLocation } from '@tanstack/react-router';
import { useEffect } from 'react';
import { SignInAgain } from '@/account/SignInAgain';
import { useAccount } from '@/account/useAccount';
import { useAccountService } from '@/app/services';
import { DialogTitle } from '@/ui/Dialog';
import { keepPlace } from './lastPlace';
import { strongWaysOf } from './strongWays';

/** What a dialog says when the last sign-in is too long ago for this. Signing in comes back to the page. */
export function SignInFirst({ to }: { to: string }) {
  const service = useAccountService();
  const account = useAccount();
  const place = useLocation();
  useEffect(() => keepPlace(place), [place]);
  if (!account) return <DialogTitle>Is it you?</DialogTitle>;
  const ways = account === 'failed' ? [] : strongWaysOf(account, service);
  return <SignInAgain ways={ways} to={to} returnTo="/admin" />;
}
