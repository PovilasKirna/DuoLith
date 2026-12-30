import { useState } from 'react';
import { useAccountService } from '@/app/services';
import { NO_CONNECTION } from './emailCode';

/** Asks first whether the last sign-in is recent enough to change the account, so that nobody finds out at the end. */
export function useIfJustSignedIn(go: () => unknown) {
  const service = useAccountService();
  const [state, setState] = useState<'ready' | 'busy' | 'sign-in-again' | 'failed'>('ready');
  async function start() {
    if (!service) return;
    setState('busy');
    try {
      const { hasJustSignedIn } = await service.read();
      if (!hasJustSignedIn) return setState('sign-in-again');
      setState('ready');
      await go();
    } catch {
      setState('failed');
    }
  }
  return {
    isBusy: state === 'busy',
    problem: state === 'failed' ? NO_CONNECTION : null,
    mustSignIn: state === 'sign-in-again',
    start: () => void start(),
    stop: () => setState('ready'),
  };
}
