import type { ReactNode } from 'react';
import { Button, Link } from 'react-email';
import { site } from './theme';

/** The one thing to do next. `to` is a page of the site. */
export function MainButton({ to, children }: { to: `/${string}`; children: ReactNode }) {
  return (
    <Button
      href={`${site}${to}`}
      className="mt-5 box-border block rounded-[16px] border-0 border-amber-edge border-b-[5px] border-solid bg-amber px-5 py-4 text-center font-bold text-[18px] text-on-amber leading-[1.2] no-underline"
    >
      {children}
    </Button>
  );
}

/** A link in the small text below the card. */
export function QuietLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="in-ink font-semibold text-ink underline">
      {children}
    </Link>
  );
}

/** Every email that people choose ends with a way to stop it. */
export type CanSwitchOff = {
  /** Switches this kind of email off for this learner, without signing in. */
  switchOff: string;
};
