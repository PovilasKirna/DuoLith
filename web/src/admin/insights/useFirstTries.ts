import { useEffect, useState } from 'react';
import { type HardLine, readHardLines } from '@/api/admin';
import { useAdmin } from '../useAdmin';

/**
 * How each line goes in every kind of exercise that has enough answers.
 * Null for someone who may not see it, and while it isn't there. The pages are of use without it.
 */
export function useFirstTries(): HardLine[] | null {
  const { me } = useAdmin();
  const [tries, setTries] = useState<HardLine[] | null>(null);
  const isAllowed = me.rights.includes('see-insights');
  useEffect(() => {
    if (!isAllowed) return;
    let isHere = true;
    readHardLines().then(
      (lines) => isHere && setTries(lines),
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, [isAllowed]);
  return tries;
}

/** Of all first tries together, so an exercise that came often counts more. */
export function percentRightOf(tries: HardLine[]): number | null {
  const all = tries.reduce((sum, { firstTries }) => sum + firstTries, 0);
  const right = tries.reduce((sum, { firstTries, percentRight }) => sum + firstTries * percentRight, 0);
  return all ? Math.round(right / all) : null;
}
