import { useCourse } from '@/app/services';
import { LITHUANIAN_LETTERS, plain } from '@/engine/text';
import { cn } from '@/lib/cn';
import { Spoken } from '@/pages/WordParts';
import type { ItemId } from '@/types';
import { GuidePage, GuideRow, GuideSection } from './GuidePage';

const alphabet = [...'aąbcčdeęėfghiįyjklmnoprsštuųūvzž'];

/** `letter` is what's blue in the line. */
type Sound = { letter: string; about: string; itemId: ItemId };

const newLetters: Sound[] = [
  { letter: 'ą', about: 'A long a, as in “father”.', itemId: '2w-sasiuvinis' },
  { letter: 'č', about: 'Like ch in “chair”.', itemId: 'w-cekis' },
  { letter: 'ę', about: 'A long, open e, like a slow “bad”.', itemId: 's-sese' },
  { letter: 'ė', about: 'A long, narrow e. Your lips are almost closed.', itemId: 'w-kate' },
  { letter: 'į', about: 'A long i, like ee in “see”.', itemId: '1p-i-mokykla' },
  { letter: 'š', about: 'Like sh in “ship”.', itemId: 'w-suo' },
  { letter: 'ų', about: 'A long u, like oo in “moon”.', itemId: 'n-kiek' },
  { letter: 'ū', about: 'The same long u.', itemId: '2w-jura' },
  { letter: 'ž', about: 'Like the s in “measure”.', itemId: 'w-zuvis' },
];
const otherSounds: Sound[] = [
  { letter: 'c', about: 'Always ts, as in “cats”.', itemId: '4w-cepelinai' },
  { letter: 'j', about: 'Like y in “yes”.', itemId: '3w-jaunas' },
  { letter: 'r', about: 'Rolled with the tip of the tongue.', itemId: 'w-raudona' },
  { letter: 'y', about: 'A long i, the same as į.', itemId: 'w-ezys' },
];
const pairs: Sound[] = [
  { letter: 'ai', about: 'Close to “eye”.', itemId: 'w-kaina' },
  { letter: 'au', about: 'Like ow in “now”.', itemId: 'w-saule' },
  { letter: 'ei', about: 'Like ay in “day”.', itemId: '1p-kur-eini' },
  { letter: 'ch', about: 'An h from the back of the mouth, as in “loch”.', itemId: '5w-sachmatai' },
  { letter: 'dž', about: 'Like j in “jam”.', itemId: '3p-nesuprantu-sio-zodzio' },
];

export function AlphabetGuide() {
  return (
    <GuidePage
      path="/guides/alphabet"
      title="The Lithuanian alphabet"
      intro={`${alphabet.length} letters, and only nine of them are new to you. Each one nearly always sounds the same, so you can soon read any word aloud.`}
      start={{ title: 'Hear them in words', text: 'The first lesson is about the new letters.' }}
    >
      <GuideSection title="All the letters">
        <ol
          lang="lt"
          aria-label="The alphabet"
          className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2"
        >
          {alphabet.map((letter) => (
            <li
              key={letter}
              className={cn(
                'rounded-xl border-2 py-2.5 text-center text-xl font-bold',
                LITHUANIAN_LETTERS.includes(letter)
                  ? 'border-(--level) bg-(--level) text-white'
                  : 'border-line',
              )}
            >
              {letter.toUpperCase()} {letter}
            </li>
          ))}
        </ol>
        <p className="mt-3.5 text-muted">The new ones have a colour. In a list, y comes right after į.</p>
      </GuideSection>
      <Sounds title="The nine new letters" sounds={newLetters} />
      <Sounds title="Letters with another sound" sounds={otherSounds} />
      <Sounds title="Two letters together" sounds={pairs} />
    </GuidePage>
  );
}

function Sounds({ title, sounds }: { title: string; sounds: Sound[] }) {
  const course = useCourse();
  return (
    <GuideSection title={title}>
      <ul>
        {sounds.map(({ letter, about, itemId }) => {
          const item = course.item(itemId);
          const text = plain(item.lt);
          const start = text.toLowerCase().indexOf(letter);
          const end = start + letter.length;
          return (
            <GuideRow key={letter} title={<span lang="lt">{letter}</span>} about={about}>
              <Spoken item={item}>
                {text.slice(0, start)}
                <b className="text-pick-text">{text.slice(start, end)}</b>
                {text.slice(end)}
              </Spoken>
            </GuideRow>
          );
        })}
      </ul>
    </GuideSection>
  );
}
