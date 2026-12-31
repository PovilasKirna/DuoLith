import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useCourse, useProgress, useSound, type WordForms, type WordNotes } from '@/app/services';
import { dayOf, isKnown, strengthOf } from '@/engine/progress';
import { plain } from '@/engine/text';
import { Speaker } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import type { Item, Word } from '@/types';
import { Button, Buttons } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { FormTable } from './FormTable';
import { Mistakes } from './Mistakes';
import { Strength } from './Strength';
import { Line, Section, Syllables } from './WordParts';
import { WordPicture } from './WordPicture';

/** One word: how well they know it, all its forms, and the lines that say it. */
export function WordPage({ word, forms, uses }: { word: Word } & WordNotes) {
  const course = useCourse();
  const { progress, setKnown } = useProgress();
  const [played, setPlayed] = useState(false);
  const [hasChosen, setHasChosen] = useState(false);
  const more = useSound().saysMore(word.id);
  const strength = strengthOf(progress.items, word.id);
  const known = isKnown(progress.items, word.id);
  const choose = (isIt: boolean) => {
    setKnown(word.id, isIt);
    setHasChosen(true);
  };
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
          <Syllables word={word} />
          {strength !== null &&
            (known ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-right py-2 pr-2.5 pl-[18px] text-right-ink">
                <span id="known" className="font-semibold">
                  You know it, so it won’t come back.
                </span>
                {/* The button that they pressed is gone, so this one gets the focus. */}
                <Button
                  variant="outline"
                  size="sm"
                  aria-describedby="known"
                  autoFocus={hasChosen}
                  onClick={() => choose(false)}
                >
                  Undo
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl bg-soft px-[18px] py-4">
                <Strength value={strength} size="large" />
                <span className="font-semibold">
                  {whenBack(progress.items[word.id]?.dueAt ?? 0, Date.now())}
                </span>
              </div>
            ))}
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

        {/* Someone else can sign in meanwhile, in another tab. */}
        <Mistakes
          key={progress.learner}
          title="Where you missed it"
          wordId={word.id}
          forms={forms}
          uses={uses}
        />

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
          <Buttons>
            {!known && (
              <Button variant="secondary" autoFocus={hasChosen} onClick={() => choose(true)}>
                I know this
              </Button>
            )}
            <Button asChild>
              <Link to="/words/$wordId/practice" params={{ wordId: word.id }}>
                Practise this word
              </Link>
            </Button>
          </Buttons>
        </div>
      )}
    </div>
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

function Sentence({ item, form, forms }: { item: Item; form: string; forms: WordForms[] }) {
  return (
    <li className="border-t-2 border-line py-3">
      <Line item={item} form={form} forms={forms} />
    </li>
  );
}
