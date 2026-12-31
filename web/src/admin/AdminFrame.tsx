import { Link, useLocation } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { Right } from '@/api/admin';
import { useFocusOnNavigation } from '@/layout/useFocusOnNavigation';
import { useIsWide } from '@/layout/useMedia';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/DropdownMenu';
import { Icon, type IconName } from '@/ui/Icon';
import { Stork } from '@/ui/Stork';
import { useAdmin } from './useAdmin';

type Place = {
  to:
    | '/admin/course'
    | '/admin/check'
    | '/admin/answers'
    | '/admin/insights'
    | '/admin/releases'
    | '/admin/people'
    | '/admin/history';
  name: string;
  icon: IconName;
  needs: Right;
};

const PLACES: Place[] = [
  { to: '/admin/course', name: 'Course', icon: 'book', needs: 'edit-course' },
  { to: '/admin/check', name: 'Check', icon: 'check', needs: 'check-lines' },
  { to: '/admin/answers', name: 'Answers', icon: 'speech', needs: 'see-insights' },
  { to: '/admin/insights', name: 'Insights', icon: 'bars', needs: 'see-insights' },
  { to: '/admin/releases', name: 'Releases', icon: 'up', needs: 'edit-course' },
  { to: '/admin/people', name: 'People', icon: 'person', needs: 'manage-people' },
  { to: '/admin/history', name: 'History', icon: 'clock', needs: 'see-history' },
];

/** What this person may use, and which of it is open. */
function usePlaces() {
  const { me } = useAdmin();
  const path = useLocation({ select: (location) => location.pathname });
  return PLACES.filter(({ needs }) => me.rights.includes(needs)).map((place) => ({
    ...place,
    current: path.startsWith(place.to) ? ('page' as const) : undefined,
  }));
}

/** The menu on the left, and the page next to it. On a phone, the menu is behind a button in the page's header. */
export function AdminFrame({ children }: { children: ReactNode }) {
  const wide = useIsWide();
  const main = useFocusOnNavigation();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      {wide && <Sidebar />}
      <main ref={main} tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
        {children}
      </main>
    </div>
  );
}

function Sidebar() {
  const { me } = useAdmin();
  const row = 'flex min-h-11.5 items-center gap-3 rounded-xl px-3 font-semibold';
  return (
    <nav
      aria-label="Admin"
      className="sticky top-0 flex h-dvh w-60 flex-none flex-col gap-1 overflow-y-auto border-r-2 border-line px-3.5 py-6"
    >
      <p className="flex items-center gap-2.5 px-2 pb-4.5 leading-tight">
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-amber">
          <Stork size={35} />
        </span>
        <span>
          <b className="block text-xl font-extrabold">Gandrius</b>
          <span className="text-sm text-muted">Admin</span>
        </span>
      </p>
      {usePlaces().map(({ to, name, icon, current }) => (
        <Link
          key={to}
          to={to}
          aria-current={current}
          className={cn(row, current ? 'bg-sun text-ink' : 'text-muted')}
        >
          <Icon name={icon} size={22} weight={2.4} />
          {name}
        </Link>
      ))}
      <p className="mt-auto px-3 pt-6 pb-2 text-sm leading-snug wrap-anywhere">
        <b className="block">{me.name}</b>
        <span className="text-muted capitalize">{me.role}</span>
      </p>
      <Link to="/" className={cn(row, 'text-muted')}>
        <Icon name="back" size={22} weight={2.4} />
        Back to learning
      </Link>
    </nav>
  );
}

function PhoneMenu() {
  const places = usePlaces();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Menu" className="-ml-2.5">
          <Icon name="menu" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {places.map(({ to, name, icon, current }) => (
          <DropdownMenuItem key={to} asChild>
            <Link to={to} aria-current={current} className="min-h-12 text-lg font-semibold">
              <Icon name={icon} />
              {name}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild>
          <Link to="/" className="min-h-12 text-lg font-semibold">
            <Icon name="back" />
            Back to learning
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type HeaderProps = {
  title: string;
  /** Only on computers, where there's room. */
  detail: string;
  /** At the end of the line. */
  children?: ReactNode;
};

export function AdminHeader({ title, detail, children }: HeaderProps) {
  const wide = useIsWide();
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3.5">
      {!wide && <PhoneMenu />}
      <div className="flex-1 max-lg:-ml-4">
        <h1 className="text-xl leading-tight font-bold lg:text-3xl lg:font-extrabold">{title}</h1>
        {wide && <p className="pt-1 text-muted">{detail}</p>}
      </div>
      {children}
    </header>
  );
}
