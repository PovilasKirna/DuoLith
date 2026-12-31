import { useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { StepPage } from '@/account/FormPage';
import { SignInButtons } from '@/account/SignInButtons';
import { useAccount } from '@/account/useAccount';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { keepPlace } from './lastPlace';
import { strongWaysOf } from './strongWays';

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

  const ways = account === 'failed' ? [] : strongWaysOf(account, service);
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
