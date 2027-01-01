import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Frame } from './Frame';
import { SidePanel } from './SidePanel';
import { Tabs } from './Tabs';
import { TopBar } from './TopBar';
import { useFocusOnNavigation } from './useFocusOnNavigation';
import { useIsWide } from './useMedia';

type Props = {
  /** The level that Learn goes back to, and that the side panel marks. */
  level: number;
  /** The level, the streak and so on, above the path on phones. */
  topBarOnPhone: boolean;
  /** Phones hide the tabs on pages with a button of their own at the bottom. */
  tabsOnPhone: boolean;
  /** False for a page that needs the width itself. */
  sidePanel: boolean;
  children: ReactNode;
};

export function Shell({ level, topBarOnPhone, tabsOnPhone, sidePanel, children }: Props) {
  const wide = useIsWide();
  const main = useFocusOnNavigation();
  return (
    <Frame
      before={wide ? <Tabs level={level} wide /> : topBarOnPhone && <TopBar level={level} />}
      after={!wide && tabsOnPhone && <Tabs level={level} wide={false} />}
      className="lg:flex-row lg:justify-center lg:gap-10 lg:px-7"
    >
      <main
        ref={main}
        tabIndex={-1}
        className={cn('flex min-w-0 flex-1 flex-col outline-none', sidePanel && 'lg:max-w-[580px]')}
      >
        {children}
      </main>
      {wide && sidePanel && <SidePanel level={level} />}
    </Frame>
  );
}
