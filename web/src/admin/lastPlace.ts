import { redirect } from '@tanstack/react-router';

const NAME = 'gandrius-panel-place';

type Place = { pathname: string; search: object };
const isInPanel = (pathname: string) => pathname.startsWith('/admin/');

/** Signing in leads away from the page, and back to the start of the panel. Only this tab knows where someone was. */
export function keepPlace({ pathname, search }: Place) {
  if (!isInPanel(pathname)) return;
  try {
    sessionStorage.setItem(NAME, JSON.stringify({ pathname, search }));
  } catch {} // Then they begin at the start.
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

/** From the start of the panel to where they were. Null when they weren't anywhere. Each page reads its own search again. */
export function toLastPlace() {
  const place = takePlace();
  return place && redirect({ to: place.pathname, search: place.search, replace: true });
}
