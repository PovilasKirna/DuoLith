import { createContext, type ReactNode, useContext } from 'react';
import { Button, Link } from 'react-email';
import { site } from './theme';

/** A page of the site. */
export type Page = `/${string}`;

/** Which email the links are in. */
export const EmailName = createContext<string | null>(null);

/**
 * Every link says which email it's in, and which link it is. The app counts that when it opens, without noting who it was.
 * The names stay the same, because old emails have them.
 */
function useAddress(to: Page, link: 'button' | 'footer') {
  const email = useContext(EmailName);
  if (!email) throw new Error(`The link to ${to} isn't in an email`);
  return `${site}${to}?email=${email}&link=${link}`;
}

/** The one thing to do next. */
export function MainButton({ to, children }: { to: Page; children: ReactNode }) {
  return (
    <Button
      href={useAddress(to, 'button')}
      className="mt-5 box-border block rounded-[16px] border-0 border-amber-edge border-b-[5px] border-solid bg-amber px-5 py-4 text-center font-bold text-[18px] text-on-amber leading-[1.2] no-underline"
    >
      {children}
    </Button>
  );
}

/** The link in the small text below the card. */
export function QuietLink({ to, children }: { to: Page; children: ReactNode }) {
  return (
    <Link href={useAddress(to, 'footer')} className="in-ink font-semibold text-ink underline">
      {children}
    </Link>
  );
}

/** Every email that people choose ends with a way to stop it. */
export type CanSwitchOff = {
  /** Switches this kind of email off for this learner, without signing in. */
  switchOff: Page;
};
