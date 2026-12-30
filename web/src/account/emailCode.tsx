import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useAccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { CodeInput, isWholeCode } from '@/ui/CodeInput';
import { Icon } from '@/ui/Icon';
import { Input } from '@/ui/Input';
import { Problem } from '@/ui/Problem';
import { whyNot } from './GoogleButton';
import { justSent, readSentCode, type SentCode, saveSentCode } from './sentCode';

export const NO_CONNECTION = 'That didn’t work. Check your connection and try again.';

type Answer<Result> = { result: Result | 'wrong' | 'ended'; triesLeft?: number | null };

/**
 * An address that gets a code, and then the code. The page says what the code is for, and can have more steps.
 * @param addTo The learner whose account gets the address. None to sign in.
 */
export function useEmailCode<Step extends string = never>(addTo?: string) {
  const service = useAccountService();
  const [sent, setSent] = useState(() => readSentCode(addTo));
  const [step, setStep] = useState<'address' | 'code' | Step>(sent ? 'code' : 'address');
  const [code, setCode] = useState('');
  const [typed, setTyped] = useState<string | null>(null);

  function show(next: SentCode) {
    saveSentCode(next);
    setSent(next);
    setCode('');
    setTyped(null);
    setStep('code');
  }

  return {
    sent,
    step,
    setStep,
    /** What is in the field for the address. Null until there was one. */
    address: typed ?? sent?.email ?? null,
    setAddress: setTyped,
    /** The digits that were tried last. */
    code,
    async send(email: string): Promise<string | null> {
      if (!service) return NO_CONNECTION;
      try {
        const answer = await service.sendCode(email);
        if (answer === 'no-address') return 'This isn’t an email address. Check it and try again.';
        if (answer === 'not-sent') return 'We couldn’t send the email. Please try again in a minute.';
        if (answer === 'sent') {
          show(justSent(email, addTo));
          return null;
        }
        const waitUntil = Date.now() + answer.wait * 1000;
        // The code from just before still works.
        if (step === 'address' && sent?.email === email && !sent.hasEnded && sent.worksUntil > Date.now()) {
          show({ ...sent, waitUntil });
          return null;
        }
        if (step === 'code' && sent) setSent({ ...sent, waitUntil });
        return `That’s enough codes for now. You can get another one in ${inWords(answer.wait)}.`;
      } catch {
        return NO_CONNECTION;
      }
    },
    /**
     * @param use Sends the digits to the API.
     * @param go What to do when they were right. Gives back what went wrong all the same, in words.
     */
    async check<Result>(
      digits: string,
      use: (typed: { email: string; code: string }) => Promise<Answer<Result>>,
      go: (result: Result) => string | null,
    ): Promise<string | null> {
      if (!sent) return NO_CONNECTION;
      setCode(digits);
      try {
        const { result, triesLeft } = await use({ email: sent.email, code: digits });
        if (result === 'wrong')
          return `That’s not the code. ${triesLeft === 1 ? '1 try' : `${triesLeft} tries`} left.`;
        if (result === 'ended') {
          saveSentCode(null);
          setSent({ ...sent, hasEnded: true });
          setStep('code');
          return 'This code doesn’t work any more. Get a new one.';
        }
        return go(result as Result);
      } catch (error) {
        return whyNot(error, NO_CONNECTION);
      }
    },
    /** Once the code was used. */
    forget() {
      saveSentCode(null);
      setSent(sent && { ...sent, hasEnded: true });
    },
  };
}

/** A whole page with a way back. */
export function StepPage({
  canGoBack,
  onBack,
  children,
}: {
  canGoBack: boolean;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 pt-5 pb-10">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Back"
        disabled={!canGoBack}
        onClick={onBack}
        className="-ml-2"
      >
        <Icon name="back" size={26} weight={3} />
      </Button>
      {children}
    </main>
  );
}

export function Title({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <header className="flex flex-col gap-3 text-center">
      <h1 ref={title} tabIndex={-1} className="font-extrabold text-3xl leading-[1.15] outline-none">
        {children}
      </h1>
      <p className="text-balance text-lg text-muted leading-snug wrap-anywhere">{detail}</p>
    </header>
  );
}

type AddressProps = Attempt & {
  address: string;
  setAddress: (typed: string) => void;
  onSend: (email: string) => Promise<string | null>;
};

export function AddressForm({ problem, isBusy, run, address, setAddress, onSend }: AddressProps) {
  const id = useId();
  const email = address.trim();
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (email) run(() => onSend(email));
      }}
    >
      <label htmlFor={id} className="-mb-2 font-bold text-lg">
        Your email address
      </label>
      <Input
        size="lg"
        id={id}
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="send"
        value={address}
        aria-invalid={!!problem}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => setAddress(event.target.value)}
      />
      {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
      <Button type="submit" disabled={isBusy || !email}>
        Email me a code
      </Button>
    </form>
  );
}

type CodeProps = Attempt & {
  /** What the code does. */
  action: string;
  sent: SentCode;
  first: string;
  onCheck: (digits: string) => Promise<string | null>;
  onSend: (email: string) => Promise<string | null>;
};

export function CodeStep({ action, problem, isBusy, run, sent, first, onCheck, onSend }: CodeProps) {
  const [digits, setDigits] = useState(first);
  const wait = useSecondsUntil(sent.waitUntil);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => input.current?.focus({ preventScroll: true }), []);

  const check = (code: string) =>
    run(async () => {
      const found = await onCheck(code);
      if (found) input.current?.select();
      return found;
    });
  return (
    <>
      <header className="flex flex-col gap-3 text-center">
        <h1 className="font-extrabold text-3xl leading-[1.15]">Check your email</h1>
        <p id={`${id}-where`} className="text-balance text-lg text-muted leading-snug wrap-anywhere">
          We sent you six digits. They work for 10 minutes, in this browser.
          <b className="block text-ink">{sent.email}</b>
        </p>
      </header>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (isWholeCode(digits) && !isBusy) check(digits);
        }}
      >
        <CodeInput
          ref={input}
          label="The six digits"
          describedBy={`${id}-where${problem ? ` ${id}-problem` : ''}`}
          isWrong={!!problem}
          isBusy={isBusy}
          value={digits}
          onChange={(typed) => {
            setDigits(typed);
            if (isWholeCode(typed) && typed !== digits) check(typed);
          }}
        />
        {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
        <Button type="submit" disabled={isBusy || !isWholeCode(digits)}>
          {action}
        </Button>
      </form>
      <Button
        variant="link"
        size="sm"
        disabled={wait > 0 || isBusy}
        className="self-center tabular-nums"
        onClick={() => run(() => onSend(sent.email))}
      >
        {wait > 0 ? `Send a new code in ${inWords(wait)}` : 'Send a new code'}
      </Button>
      <p className="text-balance text-center text-muted leading-snug">
        Nothing there? Look in the spam folder too.
      </p>
    </>
  );
}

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

function useSecondsUntil(time: number) {
  const [now, setNow] = useState(Date.now);
  const left = Math.max(0, Math.ceil((time - now) / 1000));
  const isOver = left === 0;
  useEffect(() => {
    if (isOver) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOver]);
  return left;
}

function inWords(seconds: number) {
  if (seconds < 90) return `${seconds} s`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 90 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
}
