import { splitDrill } from '@/engine/judge';
import { cx } from '@/lib/cx';
import type { Drill, Verdict } from '@/types';

type Props = { drill: Drill; picked: string | null; verdict: Verdict | null; className: string };

/** A drill's line with a gap that shows what has been picked. The word round the gap stays together. */
export function GappedLine({ drill, picked, verdict, className }: Props) {
  const { before, stem, after } = splitDrill(drill);
  const [restOfWord = ''] = /^\S*/.exec(after) ?? [];
  const colour = !verdict
    ? 'border-baltic text-pick-text'
    : verdict.ok
      ? 'border-meadow text-right-ink'
      : 'border-brick text-wrong-ink';
  return (
    <p lang="lt" className={cx('text-center leading-tight wrap-break-word', className)}>
      {before}
      <span className="inline-block max-w-full wrap-break-word">
        {stem}
        <span
          className={cx(
            'mx-[0.06em] inline-block max-w-full min-w-[0.7em] border-b-[0.09em] text-center leading-none',
            colour,
          )}
        >
          {picked ?? (
            <>
              {'\u00a0'}
              <span lang="en" className="sr-only">
                blank
              </span>
            </>
          )}
        </span>
        {restOfWord}
      </span>
      {after.slice(restOfWord.length)}
    </p>
  );
}
