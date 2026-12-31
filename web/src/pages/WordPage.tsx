import { Link } from '@tanstack/react-router';
import { type ReactNode, useId, useState } from 'react';
import { useCourse, useProgress, useSound, type WordForms, type WordNotes } from '@/app/services';
import { dayOf, strengthOf } from '@/engine/progress';
import { plain } from '@/engine/text';
import { type Ending, endingIn, formRows } from '@/engine/word-forms';
import { Speaker } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import { cn } from '@/lib/cn';
import type { Item, Word } from '@/types';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Strength } from './Strength';
import { WordPicture } from './WordPicture';

const caseNames = {
  nominative: 'Nominative',
  genitive: 'Genitive',
  dative: 'Dative',
  accusative: 'Accusative',
  instrumental: 'Instrumental',
  locative: 'Locative',
  vocative: 'Calling form',
};

/** One word: how well they know it, all its forms, and the lines that say it. */
export function WordPage({ word, forms, uses }: { word: Word } & WordNotes) {
  const course = useCourse();
  const { progress } = useProgress();
  const [played, setPlayed] = useState(false);
  const more = useSound().saysMore(word.id);
  const strength = strengthOf(progress.items, word.id);
  // An adjective has both genders, so it has none of its own.
  const gender = forms.length === 1 ? forms[0]?.gender : null;
  useTitle(plain(word.lt));

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col px-[20px] pt-3.5 lg:px-0 lg:pt-7">
      <Button asChild variant="ghost" size="icon" className="-ml-3">
        <Link to="/words" aria-label="Back to my words">
          <Icon name="back" size={28} weight={3} />
        </Link>
      </Button>

      <div className="flex flex-1 flex-col gap-[34px] pt-1.5 pb-8">
        <section className="flex flex-col gap-[18px]">
          <div className="flex items-center gap-[18px]">
            <WordPicture word={word} size="large" />
            <div className="min-w-0 flex-1 wrap-anywhere">
              <h1 lang="lt" className="text-3xl leading-[1.1] font-extrabold hyphens-auto">
                {word.lt}
              </h1>
              <p className="mt-1 mb-3 text-lg leading-snug text-muted">
                {word.en}
                {gender && `, ${gender}`}
              </p>
              <div className="flex gap-2.5">
                <Speaker itemId={word.id} text={word.lt} onPlayed={() => setPlayed(true)} />
                <Speaker itemId={word.id} text={word.lt} slow onPlayed={() => setPlayed(true)} />
              </div>
            </div>
          </div>
          {/* Some clips say the word inside a short sentence. */}
          {played && more && (
            <p role="status">
              You heard: <span lang="lt">{more.says}</span> ({more.meaning})
            </p>
          )}
          {strength !== null && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl bg-soft px-[18px] py-4">
              <Strength value={strength} size="large" />
              <span className="font-semibold">
                {whenBack(progress.items[word.id]?.dueAt ?? 0, Date.now())}
              </span>
            </div>
          )}
        </section>

        {forms.length > 0 && (
          <Section title="All its forms">
            {forms.map((each) => (
              <FormTable
                key={each.gender}
                forms={each}
                caption={forms.length > 1 ? `With a ${each.gender} word` : null}
              />
            ))}
          </Section>
        )}

        {uses.length > 0 && (
          <Section title="In sentences">
            <ul>
              {uses.map(({ itemId, form }) => (
                <Sentence key={itemId} item={course.item(itemId)} form={form} forms={forms} />
              ))}
            </ul>
          </Section>
        )}
      </div>

      {strength !== null && (
        <div className="sticky bottom-0 bg-ground pt-3 pb-[max(24px,env(safe-area-inset-bottom))] low:static">
          <Button asChild>
            <Link to="/words/$wordId/practice" params={{ wordId: word.id }}>
              Practise this word
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="text-xl leading-tight font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** "Back in 4 days", by the learner's own calendar. */
export function whenBack(dueAt: number, now: number): string {
  if (dueAt <= now) return 'Ready to review';
  if (dayOf(dueAt) === dayOf(now)) return 'Back later today';
  if (dayOf(dueAt, 1) === dayOf(now)) return 'Back tomorrow';
  let days = 2;
  while (dayOf(dueAt, days) > dayOf(now)) days++;
  return `Back in ${days} days`;
}

function FormTable({ forms, caption }: { forms: WordForms; caption: string | null }) {
  const heading = 'bg-soft px-3 py-[11px] text-left text-sm font-bold text-muted max-[359px]:px-2';
  const cell = 'border-t-2 border-line px-3 py-[11px] text-left max-[359px]:px-2';
  const captionId = useId();
  return (
    <div>
      {caption && (
        <h3 id={captionId} className="mb-2 font-semibold">
          {caption}
        </h3>
      )}
      <div className="overflow-hidden rounded-2xl border-2 border-line">
        <table aria-labelledby={caption ? captionId : undefined} className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className={heading}>
                Case
              </th>
              {forms.one && (
                <th scope="col" className={heading}>
                  One
                </th>
              )}
              {forms.many && (
                <th scope="col" className={heading}>
                  Many
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {formRows(forms).map(({ of, one, many }) => (
              <tr key={of}>
                <th scope="row" className={cn(cell, 'whitespace-nowrap font-normal text-muted')}>
                  {caseNames[of]}
                </th>
                {forms.one && <FormCell form={one} className={cell} />}
                {forms.many && <FormCell form={many} className={cell} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FormCell({ form, className }: { form: Ending | null; className: string }) {
  return (
    <td lang="lt" className={cn(className, 'font-medium wrap-break-word hyphens-auto')}>
      {form && <Form {...form} canBreak />}
    </td>
  );
}

/** The part that changes is blue. In a narrow table, a long word can break before it. */
function Form({ stem, ending, canBreak = false }: Ending & { canBreak?: boolean }) {
  return (
    <>
      {stem}
      {canBreak && <wbr />}
      <b className="text-pick-text">{ending}</b>
    </>
  );
}

function Sentence({ item, form, forms }: { item: Item; form: string; forms: WordForms[] }) {
  const text = plain(item.lt);
  const cut = endingIn(text, form, forms);
  return (
    <li className="flex items-center gap-3 border-t-2 border-line py-3">
      <Speaker itemId={item.id} text={text} />
      <div className="min-w-0 wrap-anywhere">
        <p lang="lt" className="text-lg leading-snug font-semibold">
          {cut ? (
            <>
              {cut.before}
              <Form stem={cut.stem} ending={cut.ending} />
              {cut.after}
            </>
          ) : (
            text
          )}
        </p>
        <p className="leading-snug text-muted">{item.en}</p>
      </div>
    </li>
  );
}
