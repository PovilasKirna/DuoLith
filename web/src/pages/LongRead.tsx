import { type ReactNode, useEffect, useRef } from 'react';
import { StepPage } from '@/account/FormPage';
import { useTitle } from '@/layout/useTitle';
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

/** A page that is only there to be read, such as what we save. It ends with who we are. */
export function LongRead({ title, intro, changed, onBack, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle(title);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <StepPage onBack={onBack}>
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
    </StepPage>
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
