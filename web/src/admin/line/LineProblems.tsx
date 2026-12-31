import type { LineProblem } from '@/api/admin';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { capital } from '../words';

type Props = {
  problems: LineProblem[];
  isFixed: boolean;
  isHeld: boolean;
  onReplace: (wrong: string, right: string) => void;
  onAllow: (word: string) => void;
};

/** What would stop the next release, with what can be done about it. */
export function LineProblems({ problems, isFixed, isHeld, onReplace, onAllow }: Props) {
  return problems.map(({ message, unknownWord, suggestions }) => (
    <Card key={message} className="gap-4 border-transparent bg-wrong text-wrong-ink">
      <div className="flex gap-3">
        <Icon name="warning" className="flex-none" />
        <div className="flex min-w-0 flex-col gap-1 leading-snug wrap-anywhere">
          <h2 className="font-bold">
            {unknownWord ? (
              <>
                The dictionary doesn’t know “<span lang="lt">{unknownWord}</span>”
              </>
            ) : (
              capital(message)
            )}
          </h2>
          <p>
            {suggestions[0] && (
              <>
                Did you mean “<span lang="lt">{suggestions[0]}</span>”?{' '}
              </>
            )}
            {isHeld
              ? 'It has to be solved before the line is ready.'
              : 'This stops the next release until it’s solved.'}
          </p>
        </div>
      </div>
      {unknownWord && !isFixed && (
        <div className="flex flex-wrap gap-3">
          {suggestions.map((word) => (
            <Button key={word} variant="secondary" size="side" onClick={() => onReplace(unknownWord, word)}>
              <span>
                Use <span lang="lt">{word}</span>
              </span>
            </Button>
          ))}
          <Button variant="secondary" size="side" onClick={() => onAllow(unknownWord)}>
            The word is right
          </Button>
        </div>
      )}
    </Card>
  ));
}
