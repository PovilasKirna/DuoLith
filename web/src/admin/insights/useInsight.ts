import { useEffect, useState } from 'react';
import { PanelClosed } from '@/api/admin';
import { useAdmin } from '../useAdmin';

/**
 * Numbers beside something else, which is of use without them.
 * @param read The same function each time.
 * @returns Null for someone who may not see them, and while they aren't there.
 */
export function useInsight<T>(read: () => Promise<T>): T | null {
  const { me, close } = useAdmin();
  const [numbers, setNumbers] = useState<T | null>(null);
  const isAllowed = me.rights.includes('see-insights');
  useEffect(() => {
    if (!isAllowed) return;
    let isHere = true;
    read().then(
      (loaded) => isHere && setNumbers(loaded),
      (error) => {
        if (error instanceof PanelClosed) close(error.why);
      },
    );
    return () => {
      isHere = false;
    };
  }, [read, isAllowed, close]);
  return numbers;
}
