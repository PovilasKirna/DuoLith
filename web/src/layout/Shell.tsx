import { useLocation, useRouter } from '@tanstack/react-router';
import { type ReactNode, useEffect, useRef } from 'react';
import { SidePanel } from './SidePanel';
import { Tabs } from './Tabs';
import { useIsWide } from './useMedia';

type Props = {
  /** The level that Learn goes back to, and that the side panel marks. */
  level: number;
  /** Phones hide the tabs on pages with a button of their own at the bottom. */
  tabsOnPhone: boolean;
  children: ReactNode;
};

export function Shell({ level, tabsOnPhone, children }: Props) {
  const wide = useIsWide();
  const main = useFocusOnNavigation();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {wide && <Tabs level={level} wide />}
      <div className="flex min-w-0 flex-1 flex-col lg:flex-row lg:justify-center lg:gap-10 lg:px-7">
        <main
          key="main"
          ref={main}
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col outline-none lg:max-w-[580px]"
        >
          {children}
        </main>
        {wide && <SidePanel level={level} />}
      </div>
      {!wide && tabsOnPhone && <Tabs level={level} wide={false} />}
    </div>
  );
}

/** Moves the focus to the new page, so that a screen reader or the Tab key doesn't stay on the old link. */
function useFocusOnNavigation() {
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
