import type { WrittenLine } from '@/api/admin';
import { splitDrill } from '@/engine/judge';
import { cn } from '@/lib/cn';
import type { Drill } from '@/types';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { canLeaveOut, caseName, caseOf, readFrame } from './frame';

type Props = {
  /** Null when the rules can't make it. */
  drill: Drill | null;
  written: Extract<WrittenLine, { kind: 'frame' | 'drill' }>;
  /** The text has changed, and the rules haven't answered yet. */
  isOld: boolean;
  isFixed: boolean;
  onChange: (written: WrittenLine) => void;
};

/** What a drill becomes for learners: the sentence, its choices and the tip. */
export function DrillChoices({ drill, written, isOld, isFixed, onChange }: Props) {
  const isMade = written.kind === 'frame';
  return (
    <Card>
      <CardTitle>{isMade ? 'Made by the grammar rules' : 'As learners get it'}</CardTitle>
      {drill && /\[.+?\]/.test(drill.lt) ? (
        <Choices drill={drill} written={written} isOld={isOld} isFixed={isFixed} onChange={onChange} />
      ) : (
        <p className="text-muted">There’s nothing to show until its problem is solved.</p>
      )}
      {isMade && written.avoid.length > 0 && (
        <section aria-label="Left out" className="flex flex-col gap-1">
          <h3 className="font-bold">Left out</h3>
          <p className="text-sm text-muted">These would be right too, or don’t help.</p>
          {written.avoid.map((code) => (
            <div key={code} className="flex items-center justify-between gap-3">
              {caseName(code)}
              {!isFixed && (
                <Button
                  variant="link"
                  size="sm"
                  aria-label={`Put back the ${caseName(code)}`}
                  onClick={() => onChange({ ...written, avoid: written.avoid.filter((one) => one !== code) })}
                >
                  Put back
                </Button>
              )}
            </div>
          ))}
        </section>
      )}
    </Card>
  );
}

function Choices({ drill, written, isOld, isFixed, onChange }: Props & { drill: Drill }) {
  const { before, stem, answer, after } = splitDrill(drill);
  const rest = /^\p{L}*/u.exec(after)?.[0] ?? '';
  const frame = written.kind === 'frame' ? readFrame(written.frame) : null;
  const isRight = ({ text }: Drill['options'][number]) => text === answer;
  const options = [...drill.options].sort((a, b) => Number(isRight(b)) - Number(isRight(a)));
  return (
    <>
      <p lang="lt" className="text-xl leading-snug font-bold wrap-anywhere">
        {before}
        {stem}
        <span className="border-b-3 border-baltic">{answer}</span>
        {after}
      </p>
      <ul className="flex flex-col gap-2.5">
        {options.map((option) => {
          const code = caseOf(option.name);
          const canGo =
            !isFixed &&
            !isRight(option) &&
            written.kind === 'frame' &&
            !!frame &&
            !!code &&
            canLeaveOut(frame, written.rule);
          return (
            <li
              key={option.text}
              className={cn(
                'flex min-h-12.5 items-center gap-3 rounded-xl border-2 py-1 pl-3.5 leading-snug',
                isRight(option) ? 'border-meadow bg-right text-right-ink' : 'border-line',
              )}
            >
              <span className="flex min-w-0 flex-1 flex-wrap gap-x-3">
                <b lang="lt" className="min-w-20 flex-1 wrap-break-word">
                  {stem}
                  {option.text}
                  {rest}
                </b>
                <span className="min-w-24 flex-1 wrap-break-word empty:hidden">{option.name}</span>
              </span>
              <span className="flex w-11 flex-none justify-center">
                {isRight(option) && (
                  <>
                    <Icon name="check" size={20} weight={3} />
                    <span className="sr-only">Right</span>
                  </>
                )}
                {canGo && (
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={isOld}
                    aria-label={`Leave out the ${caseName(code)}`}
                    onClick={() => onChange({ ...written, avoid: [...written.avoid, code] })}
                  >
                    <Icon name="x" size={16} weight={3} />
                  </Button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <section aria-label="The tip">
        <h3 className="font-bold">The tip</h3>
        <p className="leading-snug wrap-anywhere">{drill.tip}</p>
      </section>
    </>
  );
}
