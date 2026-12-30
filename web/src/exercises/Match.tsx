import { useEffect, useState } from 'react';
import { useCourse, useSound } from '@/app/services';
import type { ExerciseProps, ItemId } from '@/types';
import type { ChoiceState } from '@/ui/Choice';
import { Frame } from './Frame';
import { useNumberKeys } from './keys';
import { Option } from './Option';
import { useSpeech } from './speech';

type Side = 'lt' | 'en';
type Card = { side: Side; id: ItemId };
const same = (a: Card | null, b: Card) => a?.side === b.side && a.id === b.id;

function shuffled<T>(list: T[]): T[] {
  return list
    .map((value) => ({ value, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value);
}

export function Match({ step, verdict, onFinish }: ExerciseProps<'match'>) {
  const course = useCourse();
  const sound = useSound();
  const { say } = useSpeech();
  const [cards] = useState<Card[]>(() =>
    (['lt', 'en'] as const).flatMap((side) => shuffled(step.itemIds).map((id) => ({ side, id }))),
  );
  const [selected, setSelected] = useState<Card | null>(null);
  const [found, setFound] = useState<Card[]>([]);
  const [missed, setMissed] = useState<Card[]>([]);
  const [misses, setMisses] = useState(0);
  const [news, setNews] = useState('');

  useEffect(() => {
    if (!missed.length) return;
    const timer = setTimeout(() => setMissed([]), 700);
    return () => clearTimeout(timer);
  }, [missed]);

  const text = (card: Card) => course.item(card.id)[card.side];
  const isFound = (card: Card) => found.some((other) => same(other, card));

  const tap = (card: Card) => {
    if (isFound(card)) return;
    setMissed([]);
    if (card.side === 'lt') say(card.id);
    if (!selected || selected.side === card.side) {
      sound.effect('tap');
      setSelected(same(selected, card) ? null : card);
      return;
    }
    setSelected(null);
    // By meaning, not by id: two words in the course both mean “card”.
    if (course.item(selected.id).en !== course.item(card.id).en) {
      sound.effect('wrong');
      setMissed([selected, card]);
      setMisses(misses + 1);
      setNews('Not a pair');
      return;
    }
    const all = [...found, selected, card];
    setFound(all);
    setNews('That’s a pair');
    if (all.length < cards.length) sound.effect('right');
    else
      onFinish({
        ok: true,
        note: misses ? `${misses} wrong ${misses === 1 ? 'try' : 'tries'} on the way.` : undefined,
      });
  };
  useNumberKeys(cards, tap, !verdict);

  const stateOf = (card: Card): ChoiceState => {
    if (isFound(card)) return 'right';
    if (missed.some((other) => same(other, card))) return 'wrong';
    return same(selected, card) ? 'picked' : 'open';
  };
  const column = (side: Side, label: string) => (
    <fieldset aria-label={label} className="flex min-w-0 flex-col gap-4 short:gap-3 md:gap-3.5">
      {cards.map((card, index) =>
        card.side === side ? (
          <Option
            key={card.id}
            index={index}
            lang={side}
            state={stateOf(card)}
            picked={same(selected, card)}
            disabled={!!verdict}
            spent={isFound(card)}
            onPick={() => tap(card)}
            badge="top-1/2 right-3 -translate-y-1/2"
            mark="top-0.5 right-0.5 md:pointer-fine:top-1/2 md:pointer-fine:right-3 md:pointer-fine:-translate-y-1/2"
            className="min-h-[clamp(3.25rem,10.4dvh,5.5rem)] md:min-h-[clamp(3.25rem,8.5dvh,5.5rem)] px-[8px] py-1 text-xl leading-tight wrap-anywhere md:pointer-fine:px-12"
          >
            {text(card)}
          </Option>
        ) : null,
      )}
    </fieldset>
  );

  return (
    <Frame title="Match the pairs">
      <div className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] content-center gap-[14px] pb-1.5 md:mx-auto md:w-full md:max-w-2xl">
        {column('lt', 'Lithuanian words')}
        {column('en', 'Meanings')}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>
    </Frame>
  );
}
