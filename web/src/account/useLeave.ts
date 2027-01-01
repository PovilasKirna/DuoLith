import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { type LeaveOptions, type LeaveResult, useAccountService, useProgress } from '@/app/services';

/** Signing out, and deleting the account. Both end on the first page. */
export function useLeave() {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  const navigate = useNavigate();
  const [state, setState] = useState<'ready' | 'busy' | Exclude<LeaveResult, 'done' | 'gone'>>('ready');
  async function leave(options?: Omit<LeaveOptions, 'learner'>) {
    if (!service || !learner) return;
    setState('busy');
    const result = await service.leave({ learner, ...options });
    if (result === 'done' || result === 'gone') await navigate({ to: '/' });
    else setState(result);
  }
  return { state, leave, stay: () => setState('ready') };
}
