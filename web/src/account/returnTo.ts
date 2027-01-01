/* The pages from which people sign in, and that they come back to. Only pages from here, so that no link can lead somewhere else. */

const PAGES = {
  settings: '/settings',
  'signing-in': '/settings/sign-in',
  notifications: '/settings/notifications',
  admin: '/admin',
} as const;

type From = keyof typeof PAGES;
/** In the address, because signing in leaves the app. */
type Search = { from?: From };
export type ReturnTo = '/' | (typeof PAGES)[From];

const isFrom = (from: unknown): from is From => typeof from === 'string' && Object.hasOwn(PAGES, from);

export const readSearch = ({ from }: Record<string, unknown>): Search => (isFrom(from) ? { from } : {});

/** Checks again, because the router also hands on what `readSearch` left out. */
export function pageFor(search: Record<string, unknown>): ReturnTo {
  const { from } = readSearch(search);
  return from ? PAGES[from] : '/';
}

export function searchFor(page: ReturnTo): Search {
  const from = Object.keys(PAGES).find((one) => isFrom(one) && PAGES[one] === page);
  return isFrom(from) ? { from } : {};
}

/**
 * The page that signing in opens first, and that goes on to this one. Someone with a passkey has nothing to hear there, so
 * they skip it.
 */
export function pageAfter(page: ReturnTo) {
  const { from } = searchFor(page);
  return from ? `/signed-in?from=${from}` : '/signed-in';
}
