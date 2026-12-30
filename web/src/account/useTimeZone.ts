import { useEffect } from 'react';
import { useAccountService, useProgress } from '@/app/services';

/** The emails go by the learner's own time, so this says where the app is open. */
export function useTimeZone() {
  const service = useAccountService();
  const { learner } = useProgress().progress;
  useEffect(() => {
    if (!service || !learner) return;
    const tell = () => {
      if (document.visibilityState !== 'hidden') void service.tellTimeZone(learner);
    };
    tell();
    // Someone can fly to another place without closing the app.
    document.addEventListener('visibilitychange', tell);
    return () => document.removeEventListener('visibilitychange', tell);
  }, [service, learner]);
}
