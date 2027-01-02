import type { LineToEdit, WrittenLine } from '@/api/admin';
import { Button, Buttons } from '@/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/ui/Dialog';
import { voiceName, whenWas } from '../words';
import { timeName } from './frame';
import { isReply, lithuanianOf } from './written';

type Props = {
  mine: WrittenLine;
  theirs: LineToEdit;
  /** What the button says that does it all the same. */
  again: string;
  isBusy: boolean;
  onTheirs: () => void;
  onAgain: () => void;
  onClose: () => void;
};

/** Someone else saved the same line first. Nothing is lost until one of the two is chosen. */
export function LineConflict({ mine, theirs, again, isBusy, onTheirs, onAgain, onClose }: Props) {
  const [last] = theirs.history;
  // Its owner may be the one who reads this, and would wonder.
  const name = last?.isWithClaude ? 'Claude' : last?.by;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent uninvited className="sm:max-w-[600px]">
        <DialogTitle>{name ?? 'Someone else'} changed this line too</DialogTitle>
        <DialogDescription>It was saved while you were writing. Which one stays?</DialogDescription>
        <div className="grid w-full gap-3 text-left sm:grid-cols-2">
          <Text title="Yours" line={mine} other={theirs.written} />
          <Text
            title={last ? `From ${name ?? 'someone else'}, ${whenWas(last.at)}` : 'As it is now'}
            line={theirs.written}
            other={mine}
          />
        </div>
        <Buttons>
          <Button variant="secondary" disabled={isBusy} onClick={onAgain}>
            {again}
          </Button>
          <Button disabled={isBusy} onClick={onTheirs}>
            {name ? `Go on with ${name}’s` : 'Go on with the other one'}
          </Button>
        </Buttons>
        <p className="text-sm text-muted">
          {name ? `${name}’s` : 'The other one'} stays in the history of the line. Yours is only kept when you
          save it.
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** The Lithuanian, and the rest where the two differ. */
function Text({ title, line, other }: { title: string; line: WrittenLine; other: WrittenLine }) {
  const rest = restOf(line);
  const theirs = restOf(other);
  return (
    <section className="flex min-w-0 flex-col gap-1.5 rounded-2xl border-2 border-line p-4 leading-snug wrap-anywhere">
      <h3 className="font-bold">{title}</h3>
      <p lang="lt" className="text-lg">
        {line.kind === 'talk' ? line.turns.map(({ lt }) => lt).join(' / ') : lithuanianOf(line)}
      </p>
      {Object.entries(rest).map(
        ([name, text]) =>
          text !== theirs[name] && (
            <p key={name} className="text-sm text-muted">
              {name}: {text || 'none'}
            </p>
          ),
      )}
    </section>
  );
}

function restOf(line: WrittenLine): Record<string, string> {
  const english = { English: line.en };
  if (line.kind === 'word') return { ...english, Syllables: line.syllables ?? '' };
  if (line.kind === 'phrase')
    return {
      ...english,
      'Also right': line.alternatives.join(' / '),
      'Wrong tiles': line.decoys.join(', '),
    };
  if (line.kind === 'frame')
    return {
      ...english,
      Rule: line.rule,
      'Left out': line.avoid.join(', '),
      Syllables: line.syllables ?? '',
    };
  if (line.kind === 'table') return { ...english, Time: timeName(line.form) };
  if (line.kind === 'pair') return { ...english, 'Who does it': line.who, 'Whom it’s done to': line.whom };
  if (line.kind === 'number') return { ...english, 'In digits': line.shows };
  if (line.kind === 'talk')
    return {
      'What it’s called': line.en,
      'Who talks': line.people.map(({ name, voice }) => `${name} (${voiceName(voice)})`).join(', '),
      'In English': line.turns.map(({ who, en }) => `${who}: ${en}`).join(' / '),
      Questions: line.questions
        .map((asked) => {
          const about = isReply(asked)
            ? `The reply to line ${asked.replyTo}`
            : `${asked.question} ${asked.answer}`;
          return `${about} (not ${asked.wrong.join(', ')})`;
        })
        .join(' / '),
    };
  if (line.kind === 'drill')
    return {
      ...english,
      Choices: line.options.map(({ text, name }) => (name ? `${text} (${name})` : text)).join(', '),
      Tip: line.tip,
      Syllables: line.syllables ?? '',
    };
  return english;
}
