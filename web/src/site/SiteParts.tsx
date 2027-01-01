import type { ReactNode } from 'react';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { RowText, rowVariants } from '@/ui/Row';
import { Stork, type StorkMood } from '@/ui/Stork';
import { pathOf } from './guideList';
import { guides } from './guides';

/** As wide as the text of these pages gets. */
export const wide = 'mx-auto w-full max-w-[1120px] px-5';

export function SiteHeader({ isGuides = false }: { isGuides?: boolean }) {
  return (
    <header className="bg-sky">
      <div className={`${wide} flex flex-wrap items-center justify-between gap-3 py-4`}>
        <Logo />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <a
            href={pathOf(1)}
            aria-current={isGuides ? 'page' : undefined}
            className="flex min-h-11 items-center font-semibold underline-offset-7 aria-[current]:underline aria-[current]:decoration-3"
          >
            Guides
          </a>
          <Button asChild variant="outline" size="sm">
            <a href="/sign-in">Sign in</a>
          </Button>
        </div>
      </div>
    </header>
  );
}

export function Logo() {
  return (
    <a href="/" className="flex items-center gap-2.5 text-[min(1.5rem,9vw)] font-extrabold">
      <span className="grid size-11.5 flex-none place-items-center rounded-xl bg-amber">
        <Stork size={37} />
      </span>
      Gandrius
    </a>
  );
}

export function Heading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.15] font-extrabold text-balance">
      {children}
    </h2>
  );
}

/** Four guides, but not the one they're reading, and the way to all of them. */
export function GuideCards({ except }: { except?: string }) {
  return (
    <>
      <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,360px),1fr))] gap-x-4 gap-y-3">
        {guides
          .filter(({ path }) => path !== except)
          .slice(0, 4)
          .map(({ path, name, about, tile, level }) => (
            <li key={path}>
              <a href={path} className={rowVariants({ variant: 'button' })}>
                <span
                  lang="lt"
                  aria-hidden="true"
                  className={cn(
                    levelColour(level),
                    'grid size-16 flex-none place-items-center rounded-2xl bg-(--level) font-extrabold text-white',
                    tile.length > 3 ? 'text-base' : 'text-2xl',
                  )}
                >
                  {tile}
                </span>
                <RowText title={name} detail={about} />
                <Icon name="next" size={22} weight={3} className="flex-none text-muted" />
              </a>
            </li>
          ))}
      </ul>
      <div className="mx-auto mt-8 max-w-85">
        <Button asChild variant="secondary">
          <a href={pathOf(1)}>Find more guides</a>
        </Button>
      </div>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-14 bg-night text-white md:mt-23">
      <div className={`${wide} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-9`}>
        <p className="text-xl font-bold">
          <span lang="lt">Labas!</span> Your first lesson is ready.
        </p>
        <nav
          aria-label="More"
          className="flex flex-wrap gap-x-6 *:flex *:min-h-11 *:items-center *:underline"
        >
          <a href={pathOf(1)}>Guides</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="https://github.com/PovilasKirna/Gandrius">Source code</a>
        </nav>
      </div>
    </footer>
  );
}

const CLOUD = 'M0 46a22 22 0 0 1 24-22 30 30 0 0 1 56 4 20 20 0 0 1 4 40H18A20 20 0 0 1 0 46z';

/** Its nest hangs a little below its place, to stand on what comes next. */
export function OnNest({ mood }: { mood?: StorkMood }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="60 60 264 300"
      className="relative -mb-3 -ml-1.5 w-[clamp(120px,45vw,190px)] flex-none overflow-visible"
    >
      <g transform="translate(84 76)">
        <Stork size={218} shadow={false} mood={mood} />
      </g>
      <path d="M116 310c8 34 152 34 160 0z" fill="#8A5F3C" />
      <path
        d="M108 306l60 20M284 306l-64 22M126 322l80-8M270 320l-90-8"
        fill="none"
        stroke="#5E3D27"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The fields go on far above and below, so the picture fills a box of any shape. In a low box, only their tops show. */
export function Sky({ low = false }: { low?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={low ? '0 260 1280 420' : '0 0 1280 760'}
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 -z-10 size-full"
    >
      <g fill="#fff" className="hidden md:block">
        <path transform={low ? 'translate(850 330)' : 'translate(580 100) scale(1.1)'} d={CLOUD} />
        <path transform={low ? 'translate(1170 390) scale(.9)' : 'translate(1185 112)'} d={CLOUD} />
      </g>
      <path d="M0 600c140-56 260-40 400-6s300 10 420-26 300-20 460 26v186H0z" fill="#B5DD9F" />
      <path d="M0 660c160-52 330-34 500-4s330 4 470-22 210-16 310 10v146H0z" fill="#8CCB74" />
      <path d="M0 720c200-44 380-24 560 0s420 14 720-26v84H0z" fill="#4FA356" />
      {/* Dusk in dark mode. The sky has that colour already. */}
      <path d="M0-900h1280v1700H0z" className="fill-sky opacity-0 dark:opacity-55" />
    </svg>
  );
}
