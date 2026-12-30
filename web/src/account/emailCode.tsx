import { useEffect, useState } from 'react';
import { useAccountService } from '@/app/services';
import { Button } from '@/ui/Button';
import { type Attempt, DigitsPage, NO_CONNECTION } from './FormPage';
import { whyNot } from './GoogleButton';
import { justSent, readSentCode, type SentCode, saveSentCode } from './sentCode';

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

type CodeProps = {
  attempt: Attempt;
  onBack: () => void;
  /** What the code does. */
  action: string;
  sent: SentCode;
  first: string;
  onCheck: (digits: string) => Promise<string | null>;
  onSend: (email: string) => Promise<string | null>;
};

export function CodePage({ attempt, onBack, action, sent, first, onCheck, onSend }: CodeProps) {
  const wait = useSecondsUntil(sent.waitUntil);
  const isBlocked = wait > 0 || attempt.isBusy;
  return (
    <DigitsPage
      {...{ attempt, onBack, action, first, onCheck }}
      title="Check your email"
      detail={
        <>
          We sent you six digits. They work for 10 minutes, in this browser.
          <b className="block text-ink">{sent.email}</b>
        </>
      }
      help="Nothing there? Look in the spam folder too."
      more={
        <Button
          variant="link"
          size="sm"
          disabled={isBlocked}
          className="self-center tabular-nums"
          onClick={() => attempt.run(() => onSend(sent.email))}
        >
          {wait > 0 ? `Send a new code in ${inWords(wait)}` : 'Send a new code'}
        </Button>
      }
    />
  );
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
