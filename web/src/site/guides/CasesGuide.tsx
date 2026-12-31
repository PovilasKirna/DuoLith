import { useState } from 'react';
import { type CaseForms, useCourse, type WordForms } from '@/app/services';
import site from '@/content/site.json';
import { formNames } from '@/pages/endingNames';
import { FormTable } from '@/pages/FormTable';
import { Line } from '@/pages/WordParts';
import type { ItemId } from '@/types';
import { Toggle } from '@/ui/Toggle';
import { GuidePage, GuideRow, GuideSection } from './GuidePage';

const tables = site.tables as { id: ItemId; forms: WordForms }[];

/** One line for each case. A phrase has no gap, so it says which word to look at. */
const examples: { of: keyof CaseForms; itemId: ItemId; word?: ItemId; form?: string }[] = [
  { of: 'nominative', itemId: '5p-geras-draugas-visada-padeda', word: '1w-draugas', form: 'draugas' },
  { of: 'genitive', itemId: '5d-negeriu-kava' },
  { of: 'dative', itemId: '6d-rasau-laiska-draugas' },
  { of: 'accusative', itemId: '2d-piesiu-nama' },
  { of: 'instrumental', itemId: 'd-pienu' },
  { of: 'locative', itemId: '2d-mama-virtuveje' },
  { of: 'vocative', itemId: '2d-drauge' },
];

export function CasesGuide() {
  return (
    <GuidePage
      path="/guides/cases"
      title="The seven Lithuanian cases"
      intro="A case is the job a word has in the sentence. The ending shows the job, so the words can stand in almost any order."
      start={{
        title: 'You don’t learn this table by heart',
        text: 'The lessons bring one case at a time, in real sentences.',
      }}
    >
      <OneWord />
      <GuideSection title="What each case does">
        <ul>
          {examples.map((example) => (
            <Case key={example.of} {...example} />
          ))}
        </ul>
      </GuideSection>
    </GuidePage>
  );
}

function OneWord() {
  const course = useCourse();
  const [shown, setShown] = useState(tables[0]);
  if (!shown) return null;
  return (
    <GuideSection title="One word, all its endings">
      <fieldset className="mb-4 flex min-w-0 flex-wrap gap-2.5">
        <legend className="sr-only">Choose a word</legend>
        {tables.map((table) => {
          const { lt, en } = course.item(table.id);
          return (
            <Toggle key={table.id} pressed={table === shown} onClick={() => setShown(table)}>
              <span lang="lt">{lt}</span> {en}
            </Toggle>
          );
        })}
      </fieldset>
      <FormTable forms={shown.forms} />
      <p className="mt-3.5 text-muted">Look down a column: often only the last letters change.</p>
    </GuideSection>
  );
}

function Case({ of, itemId, word, form }: (typeof examples)[number]) {
  const { name, hint, about } = formNames[of];
  const course = useCourse();
  return (
    <GuideRow
      title={
        <>
          {name}{' '}
          {hint && (
            <span lang={hint.lang} className="font-normal text-muted">
              {hint.text}
            </span>
          )}
        </>
      }
      about={about}
    >
      <Line
        item={course.item(itemId)}
        form={form}
        forms={tables.filter(({ id }) => id === word).map(({ forms }) => forms)}
      />
    </GuideRow>
  );
}
