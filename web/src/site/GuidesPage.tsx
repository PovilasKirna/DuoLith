import { type ReactNode, useEffect, useRef, useState } from 'react';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { findGuides, guidesOn, pageCount, pathOf } from './guideList';
import { type Guide, guides } from './guides';
import { SiteFooter, SiteHeader, wide } from './SiteParts';
import { Field, House, Moon, OnNest, Sky } from './Sky';

/** All guides, the newest first, with a search. Each page of them is a finished page of its own. */
export function GuidesPage({ page = 1, all = guides }: { page?: number; all?: Guide[] }) {
  const [typed, setTyped] = useState('');
  const field = useRef<HTMLInputElement>(null);
  // What was typed before the page could search.
  useEffect(() => setTyped(field.current?.value ?? ''), []);
  const found = findGuides(typed, all);
  const { newest, others } = guidesOn(page, all);
  const clear = () => {
    setTyped('');
    field.current?.focus();
  };

  return (
    <>
      <SiteHeader isGuides />
      <main>
        <div className="relative isolate">
          <Sky low />
          <Field low />
          <div className={cn(wide, 'relative flex items-end justify-between gap-10 pt-4 md:pt-7')}>
            <Moon className="top-0 right-3 w-23 md:-top-8 md:right-32 md:w-28 lg:-top-10 lg:right-45 lg:w-40" />
            <House className="absolute right-4 bottom-8 w-25 md:hidden" />
            <div className="relative min-w-0 flex-1 pb-23">
              <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.08] font-extrabold text-balance wrap-anywhere">
                Guides to Lithuanian
              </h1>
              <p className="mt-3.5 max-w-[46ch] text-lg md:text-xl">
                Look up an ending, a number or a greeting. Free, and no account needed.
              </p>
              <div className="relative mt-6 max-w-[560px]">
                <Icon
                  name="search"
                  size={26}
                  className="pointer-events-none absolute top-4.25 left-4.5 text-muted"
                />
                <Input
                  ref={field}
                  type="search"
                  aria-label="Search the guides"
                  placeholder="Search the guides"
                  autoComplete="off"
                  autoCapitalize="none"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  className="min-h-15 border-ink pr-15 pl-13 text-lg font-medium [&::-webkit-search-cancel-button]:hidden"
                />
                {typed && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Clear the search"
                    onClick={clear}
                    className="absolute top-2 right-2"
                  >
                    <Icon name="x" size={20} weight={3} />
                  </Button>
                )}
              </div>
              <noscript>
                <p className="mt-3">Switch on JavaScript in this browser to search.</p>
              </noscript>
            </div>
            <House className="mb-14 w-45 flex-none max-lg:hidden" />
            <div className="relative hidden pb-15 md:block">
              <OnNest pole />
            </div>
          </div>
        </div>
        <div className={cn(wide, 'pt-6 md:pt-10')}>
          <p role="status" className="font-semibold text-muted">
            {found ? `${count(found)} about “${typed.trim()}”` : count(all)}
          </p>
          {found ? (
            found.length ? (
              <Cards guides={found} />
            ) : (
              <Nothing onClear={clear} />
            )
          ) : (
            <>
              {newest && <Newest guide={newest} />}
              <Cards guides={others} />
              <Pager page={page} last={pageCount(all)} />
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

const count = ({ length }: Guide[]) => (length === 1 ? '1 guide' : `${length || 'No'} guides`);

const card =
  'key mb-(--key-depth) overflow-hidden rounded-3xl border-2 border-line bg-panel wrap-anywhere [--key-edge:var(--color-edge)]';

function Newest({ guide }: { guide: Guide }) {
  return (
    <a href={guide.path} className={cn(levelColour(guide.level), card, 'mt-4.5 flex flex-wrap')}>
      <Cover words={guide.cover} isLarge />
      <span className="flex min-w-0 flex-[1_1_320px] flex-col justify-center gap-2.5 p-5 md:p-10">
        <span className="self-start rounded-lg bg-pick px-3 py-1 text-sm font-bold text-pick-ink">
          Newest
        </span>
        <h2 className="text-[clamp(1.625rem,3vw,2.25rem)] leading-tight font-extrabold">{guide.name}</h2>
        <span className="text-lg text-muted">{guide.summary}</span>
        <About guide={guide} />
      </span>
    </a>
  );
}

function Cards({ guides }: { guides: Guide[] }) {
  return (
    <ul className="mt-6.5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-x-5 gap-y-5.5">
      {guides.map((guide) => (
        <li key={guide.path} className="flex">
          <a href={guide.path} className={cn(levelColour(guide.level), card, 'flex min-w-0 flex-1 flex-col')}>
            <Cover words={guide.cover} />
            <span className="flex flex-1 flex-col gap-1.5 px-5 pt-4.5 pb-5">
              <h2 className="text-xl leading-tight font-bold">{guide.name}</h2>
              <span className="flex-1 text-muted">{guide.summary}</span>
              <About guide={guide} />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The picture of a guide: words from it, on the colour that it has at its top. */
function Cover({ words, isLarge = false }: { words: string[]; isLarge?: boolean }) {
  return (
    <span
      lang="lt"
      aria-hidden="true"
      className={cn(
        'flex flex-wrap items-center justify-center bg-(--level) p-4 leading-none font-bold',
        isLarge ? 'min-h-62.5 flex-[1_1_400px] gap-3 text-[2rem]' : 'min-h-39.5 gap-2.5 text-2xl',
      )}
    >
      {words.map((word, n) => (
        <span
          key={word}
          className={cn(
            'grid place-items-center rounded-2xl',
            isLarge ? 'h-18 min-w-18 px-5' : 'h-14.5 min-w-14.5 px-4',
            n === words.length - 1
              ? 'bg-white text-night shadow-[0_5px_0_rgb(0_0_0/.28)]'
              : 'bg-white/20 text-white',
          )}
        >
          {word}
        </span>
      ))}
    </span>
  );
}

const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const About = ({ guide: { topic, added } }: { guide: Guide }) => (
  <span className="text-sm font-semibold text-muted">
    <span className="text-(--level-ink)">{topic}</span> ·{' '}
    <time dateTime={added}>{day.format(new Date(added))}</time>
  </span>
);

function Nothing({ onClear }: { onClear: () => void }) {
  return (
    <div className="mx-auto flex max-w-85 flex-col items-center gap-6 pt-8 text-center">
      <p className="text-lg">Try one word, in English or in Lithuanian.</p>
      <Button variant="secondary" onClick={onClear}>
        Show all guides
      </Button>
    </div>
  );
}

function Pager({ page, last }: { page: number; last: number }) {
  if (last === 1) return null;
  return (
    <nav aria-label="Pages" className="mt-11 flex flex-wrap items-center justify-center gap-3">
      {page > 1 && <PageLink to={page - 1}>Previous</PageLink>}
      {Array.from({ length: last }, (_, n) => n + 1).map((number) =>
        number === page ? (
          <span
            key={number}
            aria-current="page"
            className="grid min-h-11.5 min-w-11.5 place-items-center rounded-xl border-3 border-pick-line bg-pick font-bold text-pick-ink"
          >
            <span className="sr-only">Page </span>
            {number}
          </span>
        ) : (
          <PageLink key={number} to={number}>
            <span className="sr-only">Page </span>
            {number}
          </PageLink>
        ),
      )}
      {page < last && <PageLink to={page + 1}>Next</PageLink>}
    </nav>
  );
}

const PageLink = ({ to, children }: { to: number; children: ReactNode }) => (
  <Button asChild variant="secondary" size="side">
    <a href={pathOf(to)}>{children}</a>
  </Button>
);
