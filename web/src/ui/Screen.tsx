import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Stork, type StorkMood } from './Stork';

const places = { top: 'pt-1 pb-6', middle: 'my-auto py-6', bottom: 'mt-auto pt-6' };

type Props = {
  /** A header with margins of its own, over the full width. */
  bar?: ReactNode;
  header?: ReactNode;
  /** Buttons, always in view. */
  footer: ReactNode;
  /** Draws a line above the buttons. */
  ruled?: boolean;
  /** Where the content sits when there is room to spare. When there isn't, it scrolls. */
  place?: keyof typeof places;
  className?: string;
  children: ReactNode;
};

/** One full screen: a header, content that scrolls when it has to, and buttons at the bottom. */
export function Screen({ bar, header, footer, ruled, place = 'middle', className, children }: Props) {
  return (
    <main className={cn('relative flex h-dvh flex-col overflow-hidden', className)}>
      {bar}
      {header && <div className="mx-auto w-full max-w-lg px-5 pt-5 pb-2">{header}</div>}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
        <div className={cn('mx-auto w-full max-w-lg px-5', places[place])}>{children}</div>
      </div>
      <div className={cn(ruled && 'border-line border-t-2')}>
        <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-5 pt-5 pb-7 [@media(max-height:480px)]:py-3 [@media(max-height:480px)_and_(min-width:480px)]:max-w-3xl [@media(max-height:480px)_and_(min-width:480px)]:flex-row">
          {footer}
        </div>
      </div>
    </main>
  );
}

/** The button to go on with. It takes the focus, so that Enter continues and screen readers start here. */
export function MainButton(props: ComponentProps<typeof Button>) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return <Button ref={button} {...props} />;
}

/** The stork in front of a circle. It shrinks on short screens, so that the words fit. */
export function Spotlight({ mood, label, large }: { mood?: StorkMood; label: string; large?: boolean }) {
  return (
    <div
      className={cn(
        'mx-auto grid aspect-square max-w-full place-items-center rounded-full [&>svg]:h-auto',
        large
          ? 'w-[clamp(130px,100dvh-540px,300px)] bg-white/25 [&>svg]:w-[87%]'
          : 'w-[clamp(120px,100dvh-560px,280px)] bg-soft [&>svg]:w-[80%]',
      )}
    >
      <Stork mood={mood} label={label} />
    </div>
  );
}
