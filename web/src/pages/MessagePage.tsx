import { type ReactNode, useEffect, useRef } from 'react';
import { useTitle } from '@/layout/useTitle';
import { Buttons } from '@/ui/Button';
import { Message, Screen } from '@/ui/Screen';
import type { StorkMood } from '@/ui/Stork';

type Props = {
  /** As a `div` it fills the space next to the tabs. */
  as?: 'main' | 'div';
  mood: StorkMood;
  title: string;
  text: string;
  /** Buttons. */
  children: ReactNode;
};

/** A full page with the stork, a message and a button. Needs no services, so it also works when loading failed. */
export function MessagePage({ as = 'main', mood, title, text, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useTitle(title);
  // The link that led here is gone. Next to the tabs, Shell takes care of the focus.
  useEffect(() => {
    if (as === 'main') heading.current?.focus({ preventScroll: true });
  }, [as]);
  const message = (
    <Message titleRef={heading} mood={mood} title={title} label={`A ${mood} stork`}>
      {text}
    </Message>
  );
  if (as === 'main') return <Screen footer={children}>{message}</Screen>;
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-5 pt-8 pb-7">
      <div className="my-auto">{message}</div>
      <Buttons>{children}</Buttons>
    </div>
  );
}
