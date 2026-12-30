import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useAccountService } from '@/app/services';
import { useTitle } from '@/layout/useTitle';
import { Button } from '@/ui/Button';
import { CodeInput, isWholeCode } from '@/ui/CodeInput';
import { Icon } from '@/ui/Icon';
import { GoogleChoice, useSignIn, whyNot } from './GoogleButton';
import { Problem } from './Problem';
import { type ReturnTo, waysOffered } from './SignInButtons';
import { justSent, readSentCode, type SentCode, saveSentCode } from './sentCode';
import { useAccount } from './useAccount';

type Props = { returnTo: ReturnTo; onBack: () => void };

const NO_CONNECTION = 'That didn’t work. Check your connection and try again.';

/** Google, or an address that gets a code. Then the code, and for an address without an account a question. */
export function SignInPage({ returnTo, onBack }: Props) {
  const service = useAccountService();
  const [sent, setSent] = useState(readSentCode);
  const [step, setStep] = useState<'address' | 'code' | 'new' | 'done'>(sent ? 'code' : 'address');
  const [code, setCode] = useState('');
  const { google, ...attempt } = useWays(returnTo);
  const account = useAccount();
  useTitle('Sign in');

  function show(next: SentCode) {
    saveSentCode(next);
    setSent(next);
    setCode('');
    setStep('code');
  }

  async function send(email: string): Promise<string | null> {
    if (!service) return NO_CONNECTION;
    try {
      const answer = await service.sendCode(email);
      if (answer === 'no-address') return 'This isn’t an email address. Check it and try again.';
      if (answer === 'not-sent') return 'We couldn’t send the email. Please try again in a minute.';
      if (answer === 'sent') {
        show(justSent(email));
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
  }

  async function check(digits: string, mayCreate = false): Promise<string | null> {
    if (!service || !sent) return NO_CONNECTION;
    setCode(digits);
    try {
      const { result, triesLeft } = await service.checkCode({ email: sent.email, code: digits, mayCreate });
      if (result === 'wrong')
        return `That’s not the code. ${triesLeft === 1 ? '1 try' : `${triesLeft} tries`} left.`;
      if (result === 'ended') {
        saveSentCode(null);
        setSent({ ...sent, hasEnded: true });
        setStep('code');
        return 'This code doesn’t work any more. Get a new one.';
      }
      if (result === 'no-account') setStep('new');
      else {
        saveSentCode(null);
        setStep('done');
        service.open(returnTo);
      }
      return null;
    } catch (error) {
      return whyNot(error, NO_CONNECTION);
    }
  }

  function back() {
    if (step === 'address') return onBack();
    attempt.forget();
    setStep('address');
  }
  if (step === 'done')
    return (
      <main className="grid min-h-dvh place-content-center px-5">
        <Title detail="Your progress is on its way.">You’re signed in</Title>
      </main>
    );
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 pt-5 pb-10">
      <button
        type="button"
        aria-label="Back"
        // The answer to a code would come too late for the page before.
        disabled={attempt.isBusy && step !== 'address'}
        onClick={back}
        className="-ml-2 grid size-11 place-items-center rounded-xl text-muted"
      >
        <Icon name="back" size={26} weight={3} />
      </button>
      {step === 'code' && sent ? (
        <CodeStep key={sent.worksUntil} {...attempt} sent={sent} first={code} onCheck={check} onSend={send} />
      ) : step === 'new' && sent ? (
        <NewStep
          {...attempt}
          account={account}
          email={sent.email}
          google={google}
          onCreate={() => check(code, true)}
        />
      ) : (
        <AddressStep {...attempt} account={account} google={google} last={sent?.email} onSend={send} />
      )}
    </main>
  );
}

function Title({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <header className="flex flex-col gap-3 text-center">
      <h1 ref={title} tabIndex={-1} className="font-extrabold text-[2.1rem] leading-[1.15] outline-none">
        {children}
      </h1>
      <p className="text-balance text-lg text-muted leading-snug wrap-anywhere">{detail}</p>
    </header>
  );
}

type AddressProps = Attempt & {
  account: ReturnType<typeof useAccount>;
  google: ReturnType<typeof useSignIn>;
  last: string | undefined;
  onSend: (email: string) => Promise<string | null>;
};

function AddressStep({ problem, isBusy, run, account, google, last, onSend }: AddressProps) {
  const service = useAccountService();
  const [typed, setTyped] = useState<string | null>(null);
  const id = useId();
  if (!service || account === 'failed')
    return <Title detail="There’s no connection right now, so you can’t sign in.">Sign in</Title>;
  if (!account) return null;

  const ways = waysOffered(account);
  if (!ways.length) return <Title detail="That isn’t possible right now. Please try later.">Sign in</Title>;
  // Someone who has to show again who they are.
  const known = account.waysToSignIn.find(({ way }) => way === 'email')?.address;
  const email = (typed ?? last ?? known ?? '').trim();
  return (
    <>
      <Title detail="Keep your progress, and go on from any device.">Sign in</Title>
      {ways.includes('google') && <GoogleChoice {...google} />}
      {ways.length > 1 && (
        <p className="flex items-center gap-4 text-muted before:h-0.5 before:flex-1 before:bg-line after:h-0.5 after:flex-1 after:bg-line">
          or
        </p>
      )}
      {ways.includes('email') && (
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
          <input
            id={id}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            value={typed ?? email}
            aria-invalid={!!problem}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={(event) => setTyped(event.target.value)}
            className="h-16 w-full rounded-[18px] border-3 border-line bg-soft px-[18px] font-medium text-ink focus:border-baltic aria-invalid:border-brick text-[1.1875rem]"
          />
          {problem && <Problem id={`${id}-problem`}>{problem}</Problem>}
          <Button type="submit" disabled={isBusy || !email}>
            Email me a code
          </Button>
        </form>
      )}
    </>
  );
}

type CodeProps = Attempt & {
  sent: SentCode;
  first: string;
  onCheck: (digits: string) => Promise<string | null>;
  onSend: (email: string) => Promise<string | null>;
};

function CodeStep({ problem, isBusy, run, sent, first, onCheck, onSend }: CodeProps) {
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
        <h1 className="font-extrabold text-[2.1rem] leading-[1.15]">Check your email</h1>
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
          Sign in
        </Button>
      </form>
      <button
        type="button"
        disabled={wait > 0 || isBusy}
        className="min-h-11 self-center px-3 font-semibold text-pick-text tabular-nums disabled:text-muted"
        onClick={() => run(() => onSend(sent.email))}
      >
        {wait > 0 ? `Send a new code in ${inWords(wait)}` : 'Send a new code'}
      </button>
      <p className="text-balance text-center text-muted leading-snug">
        Nothing there? Look in the spam folder too.
      </p>
    </>
  );
}

type NewProps = Pick<AddressProps, 'account' | 'google'> &
  Attempt & { email: string; onCreate: () => Promise<string | null> };

/** Otherwise someone who has used Google before would start again from nothing, and not know why. */
function NewStep({ problem, isBusy, run, account, email, google, onCreate }: NewProps) {
  const ways = waysOffered(account);
  const isGoogleLikely = account === 'failed' || ways.includes('google');
  return (
    <>
      <Title
        detail={
          <>
            Nobody has signed in with <b className="text-ink">{email}</b> before.
            {isGoogleLikely && ' If you used Google the last time, use it again to find your progress.'}
          </>
        }
      >
        Are you new here?
      </Title>
      <div className="flex flex-col gap-4">
        <Button disabled={isBusy || !account} onClick={() => run(onCreate)}>
          Make a new account
        </Button>
        {problem && <Problem>{problem}</Problem>}
        {ways.includes('google') && <GoogleChoice {...google} />}
      </div>
    </>
  );
}

type Attempt = {
  problem: string | null;
  isBusy: boolean;
  /** The attempt gives back what went wrong, in words. */
  run(attempt: () => Promise<string | null>): void;
};

/** Google and the email. While one of them is busy, the other has to wait, and only the last one says what went wrong. */
function useWays(returnTo: ReturnTo) {
  const google = useSignIn(returnTo);
  const email = useAttempt();
  const isBusy = google.isBusy || email.isBusy;
  return {
    ...email,
    isBusy,
    run(attempt: () => Promise<string | null>) {
      google.forget();
      email.run(attempt);
    },
    google: {
      ...google,
      isBusy,
      signIn() {
        email.forget();
        google.signIn();
      },
    },
  };
}

/** One request at a time, and what went wrong with the last one. */
function useAttempt(): Attempt & { forget(): void } {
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
