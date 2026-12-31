import type { ReactNode } from 'react';
import type { WordForms } from '@/app/services';
import { splitDrill } from '@/engine/judge';
import { plain } from '@/engine/text';
import { type Ending, endingIn } from '@/engine/word-forms';
import { Speaker } from '@/layout/Speaker';
import type { Drill, Item } from '@/types';

/* What the parts of the page of a word share. */

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="text-xl leading-tight font-bold">{title}</h2>
      {children}
    </section>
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
