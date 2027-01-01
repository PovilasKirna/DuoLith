import { type ReactNode, useEffect, useRef } from 'react';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { TextLink } from '@/ui/TextLink';

/** Somebody has to read what arrives here. */
const CONTACT = 'labas@gandrius.lt';

type Props = {
  title: string;
  intro: string;
  /** The day of the last change, as people read it. */
  changed: string;
  onBack: () => void;
  children: ReactNode;
};

/**
 * A page that is only there to be read, such as what we save. It ends with who we are. Where there's room, the way back
 * is next to the title, and stays there while the text scrolls.
 */
export function LongRead({ title, intro, changed, onBack, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle(title);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <Screen
      place="top"
      header={
        <Button
          variant="ghost"
          size="sm"
          aria-label="Back"
          onClick={onBack}
          className="-ml-2 md:absolute md:top-14.5 md:right-[calc(50%+16rem)] md:ml-0"
        >
          <Icon name="back" size={26} weight={3} />
          <span className="max-md:hidden">Back</span>
        </Button>
      }
    >
      <div className="flex flex-col gap-6 md:pt-8">
        <header className="flex flex-col gap-3">
          <h1
            ref={heading}
            tabIndex={-1}
            className="text-3xl leading-[1.1] font-extrabold outline-none wrap-anywhere"
          >
            {title}
          </h1>
          <p className="text-lg leading-normal">{intro}</p>
          <p className="text-muted">Last changed on {changed}</p>
        </header>
        {children}
        <Part title="Who we are">
          <p>
            Gandrius is made by Povilas Kirna. Write to{' '}
            <TextLink href={`mailto:${CONTACT}`}>{CONTACT}</TextLink>.
          </p>
        </Part>
      </div>
    </Screen>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 leading-normal">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted">{children}</ul>;
}
