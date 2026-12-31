import type { ReactNode } from 'react';
import { useCourse } from '@/app/services';
import { plain } from '@/engine/text';
import { Spoken } from '@/pages/WordParts';
import type { ItemId } from '@/types';
import { GuidePage, GuideRow, GuideSection } from './GuidePage';

const lt = (text: string) => <span lang="lt">{text}</span>;

const sections: { title: string; lines: { when: string; about: ReactNode; itemId: ItemId }[] }[] = [
  {
    title: 'Hello',
    lines: [
      { when: 'To a friend', about: 'At any time of the day.', itemId: 'g-labas' },
      {
        when: 'To anyone',
        about: 'In a shop, at work, and to people you don’t know.',
        itemId: 'p-labadiena',
      },
      {
        when: 'To one person',
        about: (
          <>
            {lt('Sveikas')} is for a boy or a man. For a girl or a woman it’s {lt('sveika')}.
          </>
        ),
        itemId: '2d-drauge',
      },
    ],
  },
  {
    title: 'How are you?',
    lines: [
      { when: 'Ask a friend', about: 'People expect a short answer.', itemId: 'g-kaip' },
      {
        when: 'Answer',
        about: <>The other way round is fine too: {lt('gerai, ačiū')}.</>,
        itemId: 'g-gerai',
      },
    ],
  },
  {
    title: 'Names',
    lines: [
      { when: 'Ask for a name', about: 'This is how you ask a friend or a child.', itemId: 'g-vardas' },
      { when: 'Say your own', about: 'Your name goes at the end.', itemId: 'g-mano' },
      { when: 'When you’ve met', about: 'Both of you can say it.', itemId: '5p-malonu-susipazinti' },
    ],
  },
  {
    title: 'Thank you, please and sorry',
    lines: [
      {
        when: 'Thank you',
        about: <>{lt('Ačiū')} on its own is enough. This adds a wish.</>,
        itemId: 'p-geros',
      },
      { when: 'Please', about: <>{lt('Prašau')} also means “you’re welcome”.</>, itemId: 'p-pakartokite' },
      {
        when: 'Sorry',
        about: 'For a mistake, and before you ask a stranger something.',
        itemId: '2p-kur-parkas',
      },
    ],
  },
  {
    title: 'Goodbye',
    lines: [{ when: 'To anyone', about: <>A friend can hear a short {lt('iki')}.</>, itemId: 'g-viso' }],
  },
];

export function GreetingsGuide() {
  const course = useCourse();
  return (
    <GuidePage
      path="/guides/greetings"
      title="Lithuanian greetings"
      intro="The first words you need, and who you can say them to. Tap a speaker to hear each one."
      start={{ title: 'Say them yourself', text: 'The first lessons practise these greetings.' }}
    >
      {sections.map(({ title, lines }) => (
        <GuideSection key={title} title={title}>
          <ul>
            {lines.map(({ when, about, itemId }) => {
              const item = course.item(itemId);
              return (
                <GuideRow key={itemId} title={when} about={about}>
                  <Spoken item={item}>{plain(item.lt)}</Spoken>
                </GuideRow>
              );
            })}
          </ul>
        </GuideSection>
      ))}
    </GuidePage>
  );
}
