import type { ReactNode } from 'react';
import { SidePanel } from './SidePanel';
import { Tabs } from './Tabs';
import { useFocusOnNavigation } from './useFocusOnNavigation';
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
