import { useState } from 'react';
import { type Report, useSendReport, useSound } from '@/app/services';
import { cn } from '@/lib/cn';
import type { ItemId, Verdict } from '@/types';
import { Button, Buttons } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/ui/Dialog';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';

type Props = {
  itemId: ItemId;
  /** Its name in a saved answer. */
  exercise: string;
  verdict: Verdict;
  answerId: string | null;
};

/** For a learner who thinks that the course is wrong, not they. The lesson stays as it is. */
export function ReportDialog(props: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            '-mt-3 mb-1.5 self-start px-0 short:mb-0 md:mt-0 md:mb-0 md:self-center md:px-2',
            props.verdict.ok ? 'text-right-ink' : 'text-wrong-ink',
          )}
        >
          <Icon name="flag" size={20} />
          Report a mistake
        </Button>
      </DialogTrigger>
      <DialogContent>
        <Question {...props} />
      </DialogContent>
    </Dialog>
  );
}

function Question({ itemId, exercise, verdict, answerId }: Props) {
  const send = useSendReport();
  const canHear = useSound().canHear(itemId);
  const [id] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<Report['problem'] | null>(null);
  const [state, setState] = useState<'asking' | 'sending' | 'failed' | 'sent'>('asking');
  const problems: [Report['problem'], string][] = [
    ...(verdict.ok ? [] : [['Answer', 'My answer should be right'] as [Report['problem'], string]]),
    ...(canHear ? [['Sound', 'The sound is wrong'] as [Report['problem'], string]] : []),
    ['Lithuanian', 'The Lithuanian has a mistake'],
    ['English', 'The English has a mistake'],
  ];

  async function submit() {
    if (!problem) return;
    setState('sending');
    try {
      await send({ id, itemId, exercise, problem, answerId });
      setState('sent');
    } catch {
      setState('failed');
    }
  }

  if (state === 'sent')
    return (
      <>
        <DialogTitle>Thank you</DialogTitle>
        <DialogDescription>
          We’ll look at this line. Your hearts and this lesson stay as they are.
        </DialogDescription>
        <Buttons>
          <DialogClose asChild>
            <Button autoFocus>Go on</Button>
          </DialogClose>
        </Buttons>
      </>
    );
  return (
    <>
      <DialogTitle>What’s wrong?</DialogTitle>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset can't be a flex column in every browser */}
      <div role="group" aria-label="What’s wrong" className="flex w-full flex-col gap-3.5 pb-2">
        {problems.map(([name, text]) => (
          <Choice
            key={name}
            size="row"
            state={problem === name ? 'picked' : 'open'}
            // The first try can have arrived, and the server keeps what that said.
            disabled={state !== 'asking' && problem !== name}
            onClick={() => setProblem(name)}
          >
            {text}
          </Choice>
        ))}
      </div>
      <DialogDescription className="text-base">
        We see this line and what you answered, but not who you are.
      </DialogDescription>
      {state === 'failed' && <Problem>That didn’t work. Please try again.</Problem>}
      <Buttons>
        <Button disabled={!problem || state === 'sending'} onClick={submit}>
          {state === 'failed' ? 'Try again' : 'Send'}
        </Button>
      </Buttons>
    </>
  );
}
