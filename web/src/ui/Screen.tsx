import { type ComponentProps, type ReactNode, type Ref, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { Button, Buttons } from './Button';
import { Stork, type StorkMood } from './Stork';

const places = { top: 'pt-1 pb-6', middle: 'my-auto py-6', bottom: 'mt-auto pt-6' };

type Props = {
  /** A header with margins of its own, over the full width. */
  bar?: ReactNode;
  header?: ReactNode;
  /** Buttons, in view unless the window is very low: links first, then other buttons, and the main one last. */
  footer?: ReactNode;
  /** Makes it a form. Its main button has `type="submit"`. */
  onSubmit?: () => void;
  /** Draws a line above the buttons. */
  ruled?: boolean;
  /** Where the content sits when there is room to spare. When there isn't, it scrolls. */
  place?: keyof typeof places;
  className?: string;
  children: ReactNode;
};

/** One full screen: a header, content that scrolls when it has to, and buttons at the bottom. In a very low window, everything scrolls. */
export function Screen({
  bar,
  header,
  footer,
  onSubmit,
  ruled,
  place = 'middle',
  className,
  children,
}: Props) {
  const body = (
    <>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden low:shrink-0 low:basis-auto low:overflow-y-visible">
        <div className={cn('mx-auto w-full max-w-lg px-5', places[place])}>{children}</div>
      </div>
      {footer && (
        <div className={cn(ruled && 'border-line border-t-2')}>
          <Buttons className="mx-auto max-w-lg px-5 pt-5 pb-7 low:py-3 low:min-[30rem]:max-w-3xl low:min-[30rem]:flex-row low:min-[30rem]:flex-wrap low:min-[30rem]:*:w-auto low:min-[30rem]:*:grow low:min-[30rem]:[&>[role=alert]]:w-full">
            {footer}
          </Buttons>
        </div>
      )}
    </>
  );
  return (
    <main
      className={cn(
        'relative flex h-dvh flex-col overflow-hidden low:h-auto low:min-h-dvh low:overflow-visible',
        className,
      )}
    >
      {bar}
      {header && <div className="mx-auto w-full max-w-lg px-5 pt-5 pb-2">{header}</div>}
      {onSubmit ? (
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col low:shrink-0 low:basis-auto"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {body}
        </form>
      ) : (
        body
      )}
    </main>
  );
}

/**
 * The button to go on with. It takes the focus, so that Enter continues and screen readers start here. When it's further
 * down, the title has the focus: nobody should press a button that they can't see.
 */
export function MainButton(props: ComponentProps<typeof Button>) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const isInView = button.current && button.current.getBoundingClientRect().bottom <= window.innerHeight;
    if (isInView) button.current?.focus({ preventScroll: true });
    // This can scroll, because the stork alone can fill a very low window.
    else button.current?.closest('main')?.querySelector<HTMLElement>('h1[tabindex]')?.focus();
  }, []);
  return <Button ref={button} {...props} />;
}

/** The stork in front of a circle. It shrinks on short screens, so that the words fit. */
export function Spotlight({
  mood,
  label,
  large,
  className,
}: {
  mood?: StorkMood;
  label: string;
  large?: boolean;
  /** Another colour for the circle. */
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mx-auto grid aspect-square max-w-full place-items-center rounded-full bg-soft [&>svg]:h-auto',
        large
          ? 'w-[clamp(130px,100dvh-540px,300px)] [&>svg]:w-[87%]'
          : 'w-[clamp(96px,100dvh-560px,280px)] [&>svg]:w-[80%]',
        className,
      )}
    >
      <Stork mood={mood} label={label} />
    </div>
  );
}

type MessageProps = {
  mood: StorkMood;
  /** What the stork looks like. */
  label: string;
  /** A button can point to `<id>-title` and `<id>-text`. */
  id?: string;
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
};

/** The stork with something to say, for the middle of a screen. */
export function Message({ mood, label, id, title, titleRef, children }: MessageProps) {
  return (
    <div className="flex flex-col items-center gap-4.5 text-center">
      <Spotlight mood={mood} label={label} />
      <h1
        ref={titleRef}
        id={id && `${id}-title`}
        tabIndex={-1}
        className="text-balance font-extrabold text-3xl leading-[1.15] outline-none"
      >
        {title}
      </h1>
      <p id={id && `${id}-text`} className="text-balance text-lg text-muted leading-[1.45]">
        {children}
      </p>
    </div>
  );
}
