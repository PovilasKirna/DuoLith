import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* Line icons, drawn on a 24 by 24 grid. Decorative: give the button or link around them the name. */
const paths = {
  x: (
    <>
      <path d="M5 5l14 14M19 5L5 19" />
    </>
  ),
  check: (
    <>
      <path d="M4 13l5 5L20 6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5l5 5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2.5" fill="currentColor" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  vol: (
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  phone: (
    <>
      <rect x="7.5" y="4" width="9" height="16" rx="2.5" />
      <path d="M4 9v6M20 9v6" />
    </>
  ),
  home: (
    <>
      <path d="M4 11l8-7 8 7v8.5H4z" fill="currentColor" />
    </>
  ),
  speech: (
    <>
      <path d="M4 5h16v11h-8l-5 4v-4H4zM8 10.5h8" />
    </>
  ),
  flag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 5h12l-3 4 3 4H6z" fill="currentColor" />
    </>
  ),
  gym: (
    <>
      <path d="M7 7v10M17 7v10M3.5 9.5v5M20.5 9.5v5M7 12h10" />
    </>
  ),
  cards: (
    <>
      <path d="M8 4h11v13" />
      <path d="M4 8h11v12H4z" fill="currentColor" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.5C9.5 4.8 6.5 4.5 4 5v13c2.5-.5 5.5-.2 8 1.5 2.5-1.7 5.5-2 8-1.5V5c-2.5-.5-5.5-.2-8 1.5zM12 6.5v13" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h9v3.5M17 12v3" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4L2.5 20h19zM12 10.5v4M12 17.3v.1" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8" r="4" fill="currentColor" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0z" fill="currentColor" />
    </>
  ),
  sliders: (
    <>
      <path d="M3.5 7.5H12M18 7.5h2.5M3.5 16.5H6M12 16.5h8.5" />
      <circle cx="15" cy="7.5" r="2.7" />
      <circle cx="9" cy="16.5" r="2.7" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  minus: (
    <>
      <path d="M5 12h14" />
    </>
  ),
  slow: (
    <>
      <path d="M3.5 15.5a6.8 6.8 0 0 1 13.6 0z" fill="currentColor" />
      <path d="M17 15.5c2.6 0 4-1.2 4-3.2 0-1.3-.8-2.1-1.9-2.1s-1.8.8-1.8 2M6.5 16v2.5M14 16v2.5M3.5 15.5H2" />
    </>
  ),
  forward: (
    <>
      <path d="M5 5l7 7-7 7M13 5l7 7-7 7" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7.5l8 6 8-6" />
    </>
  ),
  back: (
    <>
      <path d="M15 6l-6 6 6 6" />
    </>
  ),
  next: (
    <>
      <path d="M9 6l6 6-6 6" />
    </>
  ),
  menu: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  list: (
    <>
      <path d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" />
    </>
  ),
  bars: (
    <>
      <path d="M5 20v-7M12 20V5M19 20v-10" />
    </>
  ),
  up: (
    <>
      <path d="M12 19V6M6 11l6-6 6 6" />
    </>
  ),
  down: (
    <>
      <path d="M6 9l6 6 6-6" />
    </>
  ),
  star: (
    <>
      <path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z" fill="currentColor" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 24,
  weight = 2.6,
  className,
}: {
  name: IconName;
  size?: number;
  weight?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flex: 'none' }}
    >
      {paths[name]}
    </svg>
  );
}

const HEART =
  'M12 21C4 15 2 11 2 7.8 2 4.5 4.5 2.5 7 2.5c2.2 0 4 1.2 5 3 1-1.8 2.8-3 5-3 2.5 0 5 2 5 5.3 0 3.2-2 7.2-10 13.2z';

/** An `empty` one is a lost heart. */
export function Heart({
  size = 26,
  empty,
  className,
}: {
  size?: number;
  empty?: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={cn('flex-none', className)}
    >
      <path d={HEART} fill={empty ? 'var(--color-line)' : 'var(--color-heart)'} />
      {!empty && (
        <path
          d="M5.5 7.5c0-1.2.8-2 1.9-2.1"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity=".7"
        />
      )}
    </svg>
  );
}

export function Flame({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" style={{ flex: 'none' }}>
      <path
        d="M12.5 1.5c1 4.5 7.5 7 7.5 13a8 8 0 0 1-16 0c0-3 1.5-5 3-6.5.3 1.6 1 2.5 2 3 .2-4 1.5-7 3.5-9.5z"
        fill="var(--color-flame)"
      />
      <path d="M12 12c.5 2 3.5 3 3.5 6a3.5 3.5 0 0 1-7 0c0-2.5 2.5-3.5 3.5-6z" fill="#FFB81C" />
    </svg>
  );
}

export function Bolt({ size = 26 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" style={{ flex: 'none' }}>
      <path
        d="M14 1.5L4 14h6.5L9 22.5 20 9.5h-7z"
        fill="#FFB81C"
        stroke="#D98E00"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
