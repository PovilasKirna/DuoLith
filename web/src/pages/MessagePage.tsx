import type { ReactNode } from 'react';
import { useTitle } from '@/layout/useTitle';
import { cx } from '@/lib/cx';
import { Stork, type StorkMood } from '@/ui/Stork';

type Props = {
  /** As a `div` it fills the space next to the tabs. */
  as?: 'main' | 'div';
  mood: StorkMood;
  title: string;
  text: string;
  children: ReactNode;
};

/** A full page with the stork, a message and a button. Needs no services, so it also works when loading failed. */
export function MessagePage({ as: Root = 'main', mood, title, text, children }: Props) {
  useTitle(title);
  return (
    <Root
      className={cx(
        Root === 'main' ? 'min-h-dvh' : 'flex-1',
        'mx-auto flex max-w-md flex-col items-center justify-center gap-6 px-[20px] py-8 text-center',
      )}
    >
      <div className="grid size-[260px] max-w-full place-items-center rounded-full bg-soft">
        <Stork mood={mood} size={190} />
      </div>
      <h1 className="text-[2.1rem] leading-[1.15] font-extrabold">{title}</h1>
      <p className="text-lg leading-snug text-muted">{text}</p>
      {children}
    </Root>
  );
}
