import type { ReactNode } from 'react';
import { levelColour } from '@/layout/levelColour';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { guides } from '../guides';
import { GuideCards, Heading, Logo, SiteFooter, wide } from '../SiteParts';

const narrow = cn(wide, 'max-w-[860px]');

type Props = {
  path: string;
  title: string;
  intro: string;
  /** Beside the button to the first lesson. */
  start: { title: string; text: string };
  children: ReactNode;
};

/** What all guides share: the coloured top, a way into the lessons, and the other guides. */
export function GuidePage({ path, title, intro, start, children }: Props) {
  const level = guides.find((guide) => guide.path === path)?.level ?? 1;
  const colour = levelColour(level);
  return (
    <>
      <header className={cn(colour, 'bg-(--level) text-white')}>
        <div className={cn(wide, 'py-4')}>
          <Logo />
        </div>
      </header>
      <main className={colour}>
        <div className="bg-(--level) text-white">
          <div className={cn(narrow, 'pt-4.5 pb-8 md:pt-9 md:pb-12')}>
            <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.08] font-extrabold text-balance wrap-anywhere">
              {title}
            </h1>
            <p className="mt-3.5 max-w-[56ch] text-lg md:text-xl">{intro}</p>
          </div>
        </div>
        <div className={cn(narrow, 'flex flex-col gap-10 pt-7 md:gap-13 md:pt-12')}>
          {children}
          <section className="flex flex-wrap items-center gap-x-8 gap-y-5 rounded-3xl bg-amber/20 p-6">
            <div className="min-w-0 flex-[1_1_300px]">
              <h2 className="text-2xl leading-tight font-bold text-balance">{start.title}</h2>
              <p className="mt-2">{start.text} No account needed.</p>
            </div>
            <div className="min-w-0 flex-[1_1_240px]">
              <Button asChild>
                <a href="/welcome">Start the first lesson</a>
              </Button>
            </div>
          </section>
          {guides.length > 1 && (
            <section aria-labelledby="more">
              <Heading id="more">More guides</Heading>
              <GuideCards except={path} />
            </section>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-[1.75rem] leading-tight font-bold wrap-anywhere">{title}</h2>
      {children}
    </section>
  );
}

/** What to know on the left, and a line that shows it on the right, or below it on a phone. */
export function GuideRow({
  title,
  about,
  children,
}: {
  title: ReactNode;
  about: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-7 gap-y-2.5 border-line py-4.5 not-first:border-t-2">
      <div className="min-w-0 flex-[1_1_280px]">
        <h3 className="text-xl font-bold wrap-anywhere">{title}</h3>
        <p className="text-muted">{about}</p>
      </div>
      <div className="min-w-0 flex-[1_1_320px]">{children}</div>
    </li>
  );
}
