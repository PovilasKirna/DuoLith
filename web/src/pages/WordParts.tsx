import type { ReactNode } from 'react';
import type { WordForms } from '@/app/services';
import { splitDrill } from '@/engine/judge';
import { syllablesOf } from '@/engine/syllables';
import { plain } from '@/engine/text';
import { type Ending, endingIn } from '@/engine/word-forms';
import { Speaker } from '@/layout/Speaker';
import { cn } from '@/lib/cn';
import type { Drill, Item, Word } from '@/types';

/* What the parts of the page of a word share. */

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="text-xl leading-tight font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** The parts of a word, with the louder one filled. The writing doesn't show it, and a learner can't guess it. */
export function Syllables({ word }: { word: Said }) {
  if (syllablesOf(word).length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <LouderPart word={word} />
      <p aria-hidden="true" className="text-muted">
        The filled part is louder.
      </p>
    </div>
  );
}

type Said = Pick<Word, 'lt' | 'syllables'>;

/** Also filled for someone whose device picks the colours, which takes other fillings away. */
const LOUDER =
  'bg-ink text-ground forced-colors:bg-[Highlight] forced-colors:text-[HighlightText] forced-colors:forced-color-adjust-none';

/** `together` is for a narrow table: the word stays in one piece while it fits. */
export function LouderPart({ word, together = false }: { word: Said; together?: boolean }) {
  const parts = syllablesOf(word);
  const louder = word.syllables?.louder ?? 0;
  return (
    <p className="font-bold">
      <span
        aria-hidden="true"
        lang="lt"
        className={cn('flex flex-wrap', together ? 'max-[389px]:text-sm' : 'gap-1 text-lg')}
      >
        {parts.map((part, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the same part can come twice, and they never move
            key={i}
            className={cn(
              together ? 'rounded-md' : 'rounded-lg px-2.5 py-0.5',
              i === louder ? cn(LOUDER, together && 'px-1') : !together && 'bg-soft',
            )}
          >
            {part}
          </span>
        ))}
      </span>
      <span className="sr-only">
        In parts: <span lang="lt">{parts.join(', ')}</span>. Part {louder + 1},{' '}
        <span lang="lt">{parts[louder]}</span>, is louder.
      </span>
    </p>
  );
}

/** The part that changes is blue. In a narrow table, a long word can break before it. */
export function Form({ stem, ending, canBreak = false }: Ending & { canBreak?: boolean }) {
  return (
    <>
      {stem}
      {canBreak && <wbr />}
      <b className="text-pick-text">{ending}</b>
    </>
  );
}

function gapIn(drill: Drill): Ending & { before: string; after: string } {
  const { answer, ...rest } = splitDrill(drill);
  return { ...rest, ending: answer };
}

type LineProps = {
  item: Item;
  forms: WordForms[];
  /** The one that the line uses, if it's known. */
  form?: string;
};

/** A line with its sound and what it means. The ending of the word is blue, or else what a drill asks for. */
export function Line({ item, forms, form }: LineProps) {
  const text = plain(item.lt);
  const cut = form ? endingIn(text, form, forms) : item.kind === 'drill' ? gapIn(item) : null;
  return (
    <Spoken item={item}>
      {cut ? (
        <>
          {cut.before}
          <Form stem={cut.stem} ending={cut.ending} />
          {cut.after}
        </>
      ) : (
        text
      )}
    </Spoken>
  );
}

/** A line with its sound and what it means, written in its own way. */
export function Spoken({ item, children }: { item: Item; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Speaker itemId={item.id} text={plain(item.lt)} />
      <div className="min-w-0 wrap-anywhere">
        <p lang="lt" className="text-lg leading-snug font-semibold">
          {children}
        </p>
        <p className="leading-snug text-muted">{item.en}</p>
      </div>
    </div>
  );
}
