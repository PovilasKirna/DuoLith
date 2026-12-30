import { Link, useLocation } from '@tanstack/react-router';
import { cx } from '@/lib/cx';
import { Icon } from '@/ui/Icon';
import { Stork } from '@/ui/Stork';

/** The main navigation: a sidebar on wide screens and a bar at the bottom on phones. */
export function Tabs({ level, wide }: { level: number; wide: boolean }) {
  const path = useLocation({ select: (location) => location.pathname });
  const tab = (active: boolean) => ({
    'aria-current': active ? ('page' as const) : undefined,
    className: cx(
      'flex items-center rounded-2xl font-semibold',
      wide
        ? 'min-h-[54px] gap-3.5 px-4 text-[1.0625rem]'
        : 'min-h-11 min-w-fit flex-1 basis-[22%] flex-col justify-center gap-1 px-[2px] py-2 text-[min(0.875rem,6vw)] [@media(max-height:419px)]:flex-row [@media(max-height:419px)]:py-0',
      active ? 'bg-sun text-ink' : 'text-muted',
    ),
  });
  return (
    <nav
      aria-label="Main"
      className={cx(
        wide
          ? 'sticky top-0 flex h-dvh w-56 flex-none flex-col gap-2 overflow-y-auto border-r-2 border-line px-4 py-[26px]'
          : 'sticky bottom-0 z-10 flex flex-wrap gap-[4px] border-t-2 border-line bg-ground px-[10px] pt-2 pb-[max(12px,env(safe-area-inset-bottom))]',
      )}
    >
      {wide && (
        <p className="flex items-center gap-2.5 px-2 pb-5 text-[1.625rem] font-extrabold">
          <span className="grid size-[50px] flex-none place-items-center rounded-[14px] bg-amber">
            <Stork size={40} />
          </span>
          Gandrius
        </p>
      )}
      <Link to="/learn/$level" params={{ level }} {...tab(/^\/(learn|topic)\//.test(path))}>
        <Icon name="home" size={27} weight={2.4} />
        Learn
      </Link>
      <Link to="/practise" {...tab(path === '/practise')}>
        <Icon name="gym" size={27} weight={2.4} />
        Practise
      </Link>
      <Link to="/words" {...tab(path === '/words')}>
        <Icon name="book" size={27} weight={2.4} />
        Words
      </Link>
      <Link to="/settings" {...tab(path === '/settings')}>
        <Icon name="sliders" size={27} weight={2.4} />
        Settings
      </Link>
    </nav>
  );
}
