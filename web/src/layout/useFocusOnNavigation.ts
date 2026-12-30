import { useLocation, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

/** Moves the focus to the new page, so that a screen reader or the Tab key doesn't stay on the old link. */
export function useFocusOnNavigation() {
  const main = useRef<HTMLElement>(null);
  const path = useLocation({ select: (location) => location.pathname });
  // Coming from a page without tabs, this is new, and the page before it is the one that was shown. The address "/" shows
  // nothing, it only leads here.
  const before = useRouter().state.resolvedLocation?.pathname;
  const shown = useRef(before && before !== '/' ? before : path);
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    main.current?.focus({ preventScroll: true });
  }, [path]);
  return main;
}
