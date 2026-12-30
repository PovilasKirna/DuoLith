import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { StepPage } from '@/account/FormPage';
import { arePasskeysOffered, SignInButtons, waysOffered } from '@/account/SignInButtons';
import { useAccount } from '@/account/useAccount';
import { type Account, useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { keepPlace } from './lastPlace';

/** For someone with a role whose last strong sign-in is too long ago. */
export function OpenPanelPage() {
  const service = useAccountService();
  const account = useAccount();
  const navigate = useNavigate();
  const place = useLocation();
  useEffect(() => keepPlace(place), [place]);
  useTitle('Admin');
  const onBack = () => void navigate({ to: '/' });
  if (!account) return <StepPage onBack={onBack} />;

  const ways = account === 'failed' ? [] : strongWays(account);
  if (account !== 'failed' && arePasskeysOffered(account, service)) ways.push('passkey');
  return (
    <StepPage
      title="Is it you?"
      detail={
        ways.length
          ? 'The admin panel asks for your passkey or your authenticator app, and again after 12 hours.'
          : 'The admin panel needs your passkey, and this browser can’t use it now. Try again later, or on another device.'
      }
      onBack={onBack}
      footer={ways.length > 0 && <SignInButtons ways={ways} returnTo="/admin" />}
    />
  );
}

/** With two steps, these ask for a second one. Without them, they show too little. */
const strongWays = (account: Account) =>
  account.hasTwoSteps
    ? waysOffered(account).filter((way) => account.waysToSignIn.some((own) => own.way === way))
    : [];
