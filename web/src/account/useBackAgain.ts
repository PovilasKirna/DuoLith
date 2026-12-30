import { useEffect, useEffectEvent } from 'react';

/** Going back can show a page as it was when it was left, still waiting for the next one. */
export function useBackAgain(reset: () => void) {
  const onShow = useEffectEvent((event: PageTransitionEvent) => {
    if (event.persisted) reset();
  });
  useEffect(() => {
    const listen = (event: PageTransitionEvent) => onShow(event);
    addEventListener('pageshow', listen);
    return () => removeEventListener('pageshow', listen);
  }, []);
}
