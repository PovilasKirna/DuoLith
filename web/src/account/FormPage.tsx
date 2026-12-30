import { type ComponentProps, type ReactNode, type Ref, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Button } from '@/ui/Button';
import { CodeInput, isWholeCode } from '@/ui/CodeInput';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { Screen } from '@/ui/Screen';

export const NO_CONNECTION = 'That didn’t work. Check your connection and try again.';

type PageProps = Pick<ComponentProps<typeof Screen>, 'footer' | 'onSubmit'> & {
  title?: string;
  detail?: ReactNode;
  detailId?: string;
  /** While something is on its way whose answer would come too late for the page before. */
  isBusy?: boolean;
  /** None for a page that has to be finished. */
  onBack?: () => void;
  /** Another field takes the focus. */
  keepFocus?: boolean;
  children?: ReactNode;
};

/** A step of signing in, or of protecting an account: a way back, a title, and the buttons at the bottom. */
export function StepPage({
  title,
  detail,
  detailId,
  isBusy,
  onBack,
  keepFocus,
  children,
  ...screen
}: PageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (title && !keepFocus) heading.current?.focus({ preventScroll: true });
  }, [title, keepFocus]);
  return (
    <Screen
      place="top"
      header={
        onBack && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Back"
            disabled={isBusy}
            onClick={onBack}
            className="-ml-2"
          >
            <Icon name="back" size={26} weight={3} />
          </Button>
        )
      }
      {...screen}
    >
      <div className={cn('flex flex-col gap-6', !onBack && 'pt-10 tiny:pt-5')}>
        {title && (
          <Title ref={heading} detail={detail} detailId={detailId}>
            {title}
          </Title>
        )}
        {children}
      </div>
    </Screen>
  );
}

type TitleProps = Pick<PageProps, 'detail' | 'detailId'> & {
  ref?: Ref<HTMLHeadingElement>;
  children: string;
};

export const Title = ({ ref, detail, detailId, children }: TitleProps) => (
  <header className="flex flex-col gap-3 text-center">
    <h1 ref={ref} tabIndex={-1} className="text-balance font-extrabold text-3xl leading-[1.15] outline-none">
      {children}
    </h1>
    <p id={detailId} className="text-balance text-lg text-muted leading-snug wrap-anywhere">
      {detail}
    </p>
  </header>
);

export type Attempt = {
  problem: string | null;
  isBusy: boolean;
  /** The attempt gives back what went wrong, in words. */
  run(attempt: () => Promise<string | null>): void;
};

/** One request at a time, and what went wrong with the last one. */
export function useAttempt(): Attempt & { forget(): void } {
  const [problem, setProblem] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  async function run(attempt: () => Promise<string | null>) {
    setBusy(true);
    setProblem(null);
    setProblem(await attempt());
    setBusy(false);
  }
  return { problem, isBusy, run: (attempt) => void run(attempt), forget: () => setProblem(null) };
}

type FormProps = Pick<PageProps, 'title' | 'detail' | 'onBack'> & {
  attempt: Attempt;
  /** What the main button says. */
  action: string;
  /** The buttons under it. */
  more?: ReactNode;
};

type FieldProps = FormProps & {
  label: string;
  value: string;
  onType: (value: string) => void;
  /** @returns What went wrong, in words. */
  onSend: (value: string) => Promise<string | null>;
  /** It takes the focus. Otherwise a phone doesn't open its keyboard over the other buttons. */
  isFirst?: boolean;
  /** The page before can still use the answer. */
  mayLeave?: boolean;
  input: ComponentProps<typeof Input>;
};

/** For an address that gets a code. */
export const ADDRESS = {
  label: 'Your email address',
  action: 'Email me a code',
  mayLeave: true,
  input: { type: 'email', autoComplete: 'email', enterKeyHint: 'send' },
} satisfies Partial<FieldProps>;

/** One line of text to send. */
export function FieldPage({
  title,
  detail,
  onBack,
  attempt,
  action,
  more,
  label,
  value,
  onType,
  onSend,
  isFirst,
  mayLeave,
  input,
}: FieldProps) {
  const { problem, isBusy, run } = attempt;
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const typed = value.trim();
  useEffect(() => {
    if (isFirst) field.current?.focus({ preventScroll: true });
  }, [isFirst]);
  return (
    <StepPage
      {...{ title, detail, onBack }}
      isBusy={isBusy && !mayLeave}
      keepFocus={isFirst}
      onSubmit={() => {
        if (typed && !isBusy) run(() => onSend(typed));
      }}
      footer={
        <>
          <Button type="submit" disabled={isBusy || !typed}>
            {action}
          </Button>
          {more}
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="font-bold text-lg">
          {label}
        </label>
        <Input
          ref={field}
          size="lg"
          id={id}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          aria-invalid={!!problem}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onChange={(event) => onType(event.target.value)}
          {...input}
        />
        {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      </div>
    </StepPage>
  );
}

type DigitsProps = FormProps & {
  /** The digits that were tried before. */
  first?: string;
  onCheck: (digits: string) => Promise<string | null>;
  /** Under the digits. */
  help?: string;
  /** What the digits come from is on this page, above them. Then they don't take the focus. */
  children?: ReactNode;
};

/** Six digits, which are checked once the last one is there. */
export function DigitsPage({
  title,
  detail,
  onBack,
  attempt,
  action,
  more,
  first = '',
  onCheck,
  help,
  children,
}: DigitsProps) {
  const { problem, isBusy, run } = attempt;
  const [digits, setDigits] = useState(first);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const isLater = !!children;
  useEffect(() => {
    if (!isLater) input.current?.focus({ preventScroll: true });
  }, [isLater]);
  const check = (code: string) =>
    run(async () => {
      const found = await onCheck(code);
      if (found) input.current?.select();
      return found;
    });
  return (
    <StepPage
      {...{ title, detail, isBusy, onBack }}
      detailId={`${id}-detail`}
      keepFocus={!isLater}
      onSubmit={() => {
        if (isWholeCode(digits) && !isBusy) check(digits);
      }}
      footer={
        <>
          <Button type="submit" disabled={isBusy || !isWholeCode(digits)}>
            {action}
          </Button>
          {more}
        </>
      }
    >
      {children}
      <div className="flex flex-col gap-4">
        <CodeInput
          ref={input}
          label="The six digits"
          describedBy={`${id}-detail${problem ? ` ${id}-problem` : ''}`}
          isWrong={!!problem}
          isBusy={isBusy}
          value={digits}
          onChange={(typed) => {
            setDigits(typed);
            if (isWholeCode(typed) && typed !== digits) check(typed);
          }}
        />
        {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      </div>
      {help && <p className="text-balance text-center text-muted leading-snug">{help}</p>}
    </StepPage>
  );
}
