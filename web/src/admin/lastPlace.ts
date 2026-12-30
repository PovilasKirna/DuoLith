import { redirect } from '@tanstack/react-router';

const NAME = 'gandrius-panel-place';
const START = '/admin/check';

type Place = { pathname: string; search: object };
const isInPanel = (pathname: string) => pathname.startsWith('/admin/');

/** Signing in leads away from the page, and back to the start of the panel. Only this tab knows where someone was. */
export function keepPlace({ pathname, search }: Place) {
  if (!isInPanel(pathname)) return;
  try {
    sessionStorage.setItem(NAME, JSON.stringify({ pathname, search }));
  } catch {} // Then they start at the first page.
}

function takePlace(): Place | null {
  try {
    const place = JSON.parse(sessionStorage.getItem(NAME) ?? 'null');
    sessionStorage.removeItem(NAME);
    return typeof place?.pathname === 'string' && isInPanel(place.pathname) ? place : null;
  } catch {
    return null;
  }
}

/** From the start of the panel to where they were, or to its first page. Each page reads its own search again. */
export function toLastPlace() {
  const { pathname, search } = takePlace() ?? { pathname: START, search: {} };
  return redirect({ to: pathname, search, replace: true });
}
