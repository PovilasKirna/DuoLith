import { Button } from '@/ui/Button';
import { Stork } from '@/ui/Stork';

/** As wide as the text of these pages gets. */
export const wide = 'mx-auto w-full max-w-[1120px] px-5';

export function SiteHeader() {
  return (
    <header className="bg-sky">
      <div className={`${wide} flex flex-wrap items-center justify-between gap-3 py-4`}>
        <a href="/" className="flex items-center gap-2.5 text-[min(1.5rem,9vw)] font-extrabold">
          <span className="grid size-11.5 flex-none place-items-center rounded-xl bg-amber">
            <Stork size={37} />
          </span>
          Gandrius
        </a>
        <Button asChild variant="outline" size="sm">
          <a href="/sign-in">Sign in</a>
        </Button>
      </div>
    </header>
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
          <a href="/privacy">Privacy</a>
          <a href="https://github.com/PovilasKirna/Gandrius">Source code</a>
        </nav>
      </div>
    </footer>
  );
}

const CLOUD = 'M0 46a22 22 0 0 1 24-22 30 30 0 0 1 56 4 20 20 0 0 1 4 40H18A20 20 0 0 1 0 46z';

/** The fields go on far above and below, so the picture fills a box of any shape. */
export function Sky() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1280 760"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 -z-10 size-full"
    >
      <g fill="#fff" className="hidden md:block">
        <path transform="translate(580 100) scale(1.1)" d={CLOUD} />
        <path transform="translate(1185 112)" d={CLOUD} />
      </g>
      <path d="M0 600c140-56 260-40 400-6s300 10 420-26 300-20 460 26v186H0z" fill="#B5DD9F" />
      <path d="M0 660c160-52 330-34 500-4s330 4 470-22 210-16 310 10v146H0z" fill="#8CCB74" />
      <path d="M0 720c200-44 380-24 560 0s420 14 720-26v84H0z" fill="#4FA356" />
      {/* Dusk in dark mode. The sky has that colour already. */}
      <path d="M0-900h1280v1700H0z" className="fill-sky opacity-0 dark:opacity-55" />
    </svg>
  );
}
