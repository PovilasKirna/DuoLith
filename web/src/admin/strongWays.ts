import { arePasskeysOffered, waysOffered } from '@/account/SignInButtons';
import type { Account, AccountService } from '@/app/services';

/** The ways to sign in that are enough for the panel. */
export function strongWaysOf(account: Account, service: AccountService | null): string[] {
  // With two steps, these ask for a second one. Without them, they show too little.
  const ways = account.hasTwoSteps
    ? waysOffered(account).filter((way) => account.waysToSignIn.some((own) => own.way === way))
    : [];
  return arePasskeysOffered(account, service) ? [...ways, 'passkey'] : ways;
}
