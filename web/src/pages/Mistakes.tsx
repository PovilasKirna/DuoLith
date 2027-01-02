import { useEffect, useState } from 'react';
import {
  type Course,
  type Mistake,
  useCourse,
  useFindMistakes,
  useProgress,
  type WordNotes,
} from '@/app/services';
import { markDrill, markMeaning, markNumber, markPair, markPicture, splitDrill } from '@/engine/judge';
import { dayOf } from '@/engine/progress';
import type { Drill, DrillForm, Item, ItemId } from '@/types';
import { Line, Section } from './WordParts';

type Props = { title: string } & (
  | ({ wordId: ItemId; form?: undefined } & WordNotes)
  | { form: DrillForm; wordId?: undefined; forms?: undefined; uses?: undefined }
);

/** What they last answered wrong with a word or a form, if there's anything. Without a connection it's left out. */
export function Mistakes({ title, wordId, form, forms = [], uses = [] }: Props) {
  const course = useCourse();
  const find = useFindMistakes();
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const { learner } = useProgress().progress;
  useEffect(() => {
    // The server knows nothing yet about someone new, or about progress that is still on its way.
    if (!learner) return;
    let isHere = true;
    find(form ? { form } : { wordId }).then(
      (found) => isHere && setMistakes(found),
      () => {},
    );
    return () => {
      isHere = false;
    };
  }, [find, learner, wordId, form]);

  const shown = mistakes.flatMap((mistake) => {
    const item = course.items.find(({ id }) => id === mistake.itemId);
    const answer = item && answerOf(mistake, item, course);
    return answer ? [{ mistake, item, answer }] : [];
  });
  if (!shown.length) return null;
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-3">
        {shown.map(({ mistake, item, answer }) => (
          <li key={item.id} className="rounded-[20px] border-2 border-line p-4">
            <Line item={item} forms={forms} form={uses.find(({ itemId }) => itemId === item.id)?.form} />
            <p className="mt-3 wrap-break-word">
              You {answer.how}{' '}
              <s lang={answer.lang} className="text-wrong-ink">
                {answer.text}
              </s>{' '}
              {whenMissed(Date.parse(mistake.at), Date.now())}.{answer.why && ` ${answer.why}`}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

type Answer = { how: 'picked' | 'wrote'; text: string; lang: 'lt' | 'en'; why?: string };

/** Null when the word that they picked has left the course. */
function answerOf({ exercise, given }: Mistake, item: Item, course: Course): Answer | null {
  if (exercise === 'picture' || exercise === 'word') {
    const picked = course.items.find(({ id }) => id === given);
    if (item.kind !== 'word' || picked?.kind !== 'word') return null;
    return exercise === 'picture'
      ? { how: 'picked', text: picked.lt, lang: 'lt', why: markPicture(item, picked).note }
      : { how: 'picked', text: picked.en, lang: 'en', why: markMeaning(item, picked).note };
  }
  // A talk is more than one line, so there's no single one to show here.
  if (item.kind === 'talk') return null;
  if (item.kind === 'drill' && (exercise === 'ending' || exercise === 'letter'))
    return {
      how: 'picked',
      text: pickedIn(item, exercise, given),
      lang: 'lt',
      why: markDrill(item, given).note,
    };
  if (item.kind === 'pair' && exercise === 'pair')
    return { how: 'picked', text: given, lang: 'en', why: markPair(item, given).note };
  if (item.kind === 'number' && exercise === 'number')
    return { how: 'picked', text: given, lang: 'en', why: markNumber(item, given).note };
  if (exercise === 'table') return { how: 'picked', text: given, lang: 'lt' };
  return { how: 'wrote', text: given, lang: exercise === 'meaning' ? 'en' : 'lt' };
}

const pickedIn = (drill: Drill, exercise: string, given: string) =>
  exercise === 'ending' ? `${splitDrill(drill).stem}${given}` : given;

const WEEK = 7;

/** "on Monday", by the learner's own calendar, and with the date once that could be another Monday. */
export function whenMissed(at: number, now: number): string {
  const day = dayOf(at);
  if (day >= dayOf(now)) return 'today';
  if (day === dayOf(now, 1)) return 'yesterday';
  const then = new Date(at);
  if (day > dayOf(now, WEEK)) return `on ${then.toLocaleDateString('en-GB', { weekday: 'long' })}`;
  const year = then.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  return `on ${then.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year })}`;
}
