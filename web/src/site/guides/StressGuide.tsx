import { type ReactNode, useState } from 'react';
import { useCourse } from '@/app/services';
import { plain } from '@/engine/text';
import { cn } from '@/lib/cn';
import { formNames } from '@/pages/endingNames';
import { LouderPart, Spoken } from '@/pages/WordParts';
import type { ItemId } from '@/types';
import { Toggle } from '@/ui/Toggle';
import { GuidePage, GuideRow, GuideSection } from './GuidePage';
import { CASES, PATTERNS, said } from './stress';

/** `word` is the one in the line to listen for. */
type Example = { title: ReactNode; about: ReactNode; itemId: ItemId; word: string };

const lt = (text: string) => <span lang="lt">{text}</span>;

const places: Example[] = [
  { title: 'The first part', about: 'As in most English words.', itemId: 'w-saule', word: 'SAU-lė' },
  { title: 'One in the middle', about: 'Only in longer words.', itemId: '1w-piestukas', word: 'pieš-TU-kas' },
  {
    title: 'The last part',
    about: <>Long isn’t the same as loud: the {lt('y')} here is long, but the last part is louder.</>,
    itemId: '1w-mokykla',
    word: 'mo-kyk-LA',
  },
];

const help: Example[] = [
  {
    title: <>Nouns in {lt('-as')}</>,
    about: <>The {lt('-as')} is never the louder part.</>,
    itemId: '1w-draugas',
    word: 'DRAU-gas',
  },
  {
    title: 'What you see or have',
    about: (
      <>
        One thing in the accusative is never louder at the end: not on {lt('-ą')}, {lt('-ę')}, {lt('-į')} or{' '}
        {lt('-ų')}.
      </>
    ),
    itemId: 'q-kate',
    word: 'KA-tę',
  },
  {
    title: (
      <>
        {lt('a')} and {lt('e')} get longer
      </>
    ),
    about:
      'In the louder part they’re usually long, but not at the end of a word. Here, only the first a is long.',
    itemId: '1w-vakaras',
    word: 'VA-ka-ras',
  },
];

const sameLetters: Example[] = [
  { title: lt('dovanos'), about: 'Several presents.', itemId: '1d-trys-dovanos', word: 'DO-va-nos' },
  {
    title: lt('dovanos'),
    about: 'One present, in the genitive.',
    itemId: '7d-ieskau-dovana-draugei',
    word: 'do-va-NOS',
  },
  { title: lt('vaisius'), about: 'One fruit.', itemId: '7w-vaisius', word: 'VAI-sius' },
  {
    title: lt('vaisius'),
    about: 'Several fruits, in the accusative.',
    itemId: '4d-vaikai-valgyti-vaisius',
    word: 'vai-SIUS',
  },
];

const marks = [
  { marked: 'mokyklà', about: 'The louder part is short.', itemId: '1w-mokykla' },
  { marked: 'brólis', about: 'It’s long, and its start is the strongest.', itemId: 'w-brolis' },
  { marked: 'vãkaras', about: 'It’s long, and gets stronger towards its end.', itemId: '1w-vakaras' },
];

export function StressGuide() {
  const course = useCourse();
  return (
    <GuidePage
      path="/guides/stress"
      title="Lithuanian stress"
      intro="In every word of two parts or more, one part is louder. Lithuanian doesn’t write which one, so you learn it by ear, together with the word."
      start={{
        title: 'Learn it by listening',
        text: 'In the lessons you hear each word as you learn it. Say it aloud too.',
      }}
    >
      <Examples title="It can be any part" intro="The filled part is the louder one." examples={places} />
      <FourPatterns />
      <Examples title="Three things that help" examples={help} />
      <Examples title="Same letters, another stress" examples={sameLetters} />
      <GuideSection title="The marks in a dictionary">
        <p>
          Dictionaries and textbooks put a mark on the louder part. Nobody else writes them, so leave them
          out.
        </p>
        <ul>
          {marks.map(({ marked, about, itemId }) => (
            <GuideRow key={marked} title={lt(marked)} about={about}>
              <Spoken item={course.item(itemId)}>{course.item(itemId).lt}</Spoken>
            </GuideRow>
          ))}
        </ul>
      </GuideSection>
    </GuidePage>
  );
}

function Examples({ title, intro, examples }: { title: string; intro?: string; examples: Example[] }) {
  const course = useCourse();
  return (
    <GuideSection title={title}>
      {intro && <p>{intro}</p>}
      <ul>
        {examples.map(({ title, about, itemId, word }) => {
          const item = course.item(itemId);
          return (
            <GuideRow key={itemId} title={title} about={about}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <Spoken item={item}>{plain(item.lt)}</Spoken>
                <LouderPart word={said(word)} />
              </div>
            </GuideRow>
          );
        })}
      </ul>
    </GuideSection>
  );
}

function FourPatterns() {
  const course = useCourse();
  const [shown, setShown] = useState(PATTERNS[0]);
  if (!shown) return null;
  const heading = 'bg-soft px-3 py-[11px] text-left text-sm font-bold text-muted max-[389px]:px-2';
  const cell = 'border-t-2 border-line px-3 py-[11px] text-left max-[389px]:px-2';
  return (
    <GuideSection title="It can move">
      <p className="mb-4">
        Another ending can make another part louder. Every noun follows one of four patterns, and a dictionary
        gives the number.
      </p>
      <fieldset className="mb-4 flex min-w-0 flex-wrap gap-2.5">
        <legend className="sr-only">Choose a pattern</legend>
        {PATTERNS.map((pattern, at) => (
          <Toggle key={pattern.itemId} pressed={pattern === shown} onClick={() => setShown(pattern)}>
            {at + 1} {lt(course.item(pattern.itemId).lt)}
          </Toggle>
        ))}
      </fieldset>
      <div className="mb-4 flex flex-wrap items-center gap-x-7 gap-y-2.5">
        <Spoken item={course.item(shown.itemId)}>{course.item(shown.itemId).lt}</Spoken>
        <p role="status">{shown.about}</p>
      </div>
      <div className="overflow-hidden rounded-2xl border-2 border-line">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {['Case', 'One', 'Many'].map((name) => (
                <th key={name} scope="col" className={heading}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CASES.map((of, at) => (
              <tr key={of}>
                <th
                  scope="row"
                  className={cn(cell, 'whitespace-nowrap font-normal text-muted max-[389px]:text-sm')}
                >
                  {formNames[of].name}
                </th>
                {[shown.one, shown.many].map((forms) => (
                  <td key={forms === shown.one ? 'one' : 'many'} className={cell}>
                    <LouderPart word={said(forms[at] ?? '')} together />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GuideSection>
  );
}
