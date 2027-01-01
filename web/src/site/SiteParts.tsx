import type { ReactNode } from 'react';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { RowText, rowVariants } from '@/ui/Row';
import { Stork } from '@/ui/Stork';
import { pathOf } from './guideList';
import { guides } from './guides';

/** As wide as the text of these pages gets. */
export const wide = 'mx-auto w-full max-w-[1120px] px-5';

/** Stands on the sky of the picture below it. */
export function SiteHeader({ isGuides = false }: { isGuides?: boolean }) {
  return (
    <header className="relative z-10">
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
