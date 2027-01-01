import { createContext, type ReactNode, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { useIsWide } from './useMedia';

const FooterPlace = createContext<HTMLElement | null>(null);

type Props = {
  /** Stays in view: next to the page on a wide screen, and above it on a phone. */
  before: ReactNode;
  /** Stays in view under the page. */
  after?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * Around a page. On a phone, only what's between the bars scrolls, so the bars can't be dragged along and the scrollbar
 * ends where they begin. A wide screen scrolls as a whole, next to a menu that stays. So does a very low window, where the
 * buttons of a page come after the rest, because they would leave no room there.
 */
export function Frame({ before, after, className, children }: Props) {
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  return (
    <FooterPlace value={footer}>
      <div className="flex min-h-dvh flex-col lg:flex-row max-lg:not-low:h-dvh max-lg:not-low:overflow-hidden">
        {before}
        <div
          data-scroll-restoration-id="page"
          // Without "relative", labels that only screen readers see would stretch the whole page.
          className={cn(
            'relative flex min-w-0 flex-1 flex-col max-lg:not-low:min-h-0 max-lg:not-low:overflow-x-hidden max-lg:not-low:overflow-y-auto max-lg:not-low:overscroll-contain',
            className,
          )}
        >
          {children}
        </div>
        <footer ref={setFooter} className="flex-none empty:hidden" />
        {after}
      </div>
    </FooterPlace>
  );
}

/** The buttons of a page, always in view. Only in a very low window, they come after the rest. */
export function PageFooter({ className, children }: { className?: string; children: ReactNode }) {
  const wide = useIsWide();
  const place = useContext(FooterPlace);
  const look = cn('bg-ground pt-3 pb-[max(24px,env(safe-area-inset-bottom))]', className);
  if (wide) return <div className={cn('sticky bottom-0 low:static', look)}>{children}</div>;
  return (
    place &&
    createPortal(<div className={cn('mx-auto w-full max-w-[620px] px-5', look)}>{children}</div>, place)
  );
}
