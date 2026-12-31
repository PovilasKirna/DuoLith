import { useEffect } from 'react';

/** What isn't saved is gone with the tab, so the browser asks before it closes. */
export function useStayOnPage(isUnsaved: boolean) {
  useEffect(() => {
    if (!isUnsaved) return;
    const stay = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [isUnsaved]);
}
