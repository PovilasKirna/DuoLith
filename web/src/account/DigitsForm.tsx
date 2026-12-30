import { type RefObject, useId, useRef, useState } from 'react';
import { Button } from '@/ui/Button';
import { CodeInput, isWholeCode } from '@/ui/CodeInput';
import { Problem } from '@/ui/Problem';
import type { Attempt } from './emailCode';

type Props = Attempt & {
  label: string;
  /** What the button says. The last digit does the same. */
  action: string;
  /** Where the digits come from, for screen readers. */
  describedBy?: string;
  first?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onCheck: (digits: string) => Promise<string | null>;
};

/** Six digits, which are checked once the last one is there. */
export function DigitsForm({
  label,
  action,
  describedBy = '',
  first = '',
  inputRef,
  onCheck,
  problem,
  isBusy,
  run,
}: Props) {
  const [digits, setDigits] = useState(first);
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const id = useId();
  const check = (code: string) =>
    run(async () => {
      const found = await onCheck(code);
      if (found) input.current?.select();
      return found;
    });
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isWholeCode(digits) && !isBusy) check(digits);
      }}
    >
      <CodeInput
        ref={input}
        label={label}
        describedBy={`${describedBy}${problem ? ` ${id}-problem` : ''}`.trim() || undefined}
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
  );
}
