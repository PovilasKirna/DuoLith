import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { SidePanel } from './SidePanel';
import { Tabs } from './Tabs';
import { useFocusOnNavigation } from './useFocusOnNavigation';
import { useIsWide } from './useMedia';

type Props = {
  /** The level that Learn goes back to, and that the side panel marks. */
  level: number;
  /** Phones hide the tabs on pages with a button of their own at the bottom. */
  tabsOnPhone: boolean;
  /** False for a page that needs the width itself. */
  sidePanel: boolean;
  children: ReactNode;
};

export function Shell({ level, tabsOnPhone, sidePanel, children }: Props) {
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
          className={cn('flex min-w-0 flex-1 flex-col outline-none', sidePanel && 'lg:max-w-[580px]')}
        >
          {children}
        </main>
        {wide && sidePanel && <SidePanel level={level} />}
      </div>
      {!wide && tabsOnPhone && <Tabs level={level} wide={false} />}
    </div>
  );
}
