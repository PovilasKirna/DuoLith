import { useDeferredValue, useMemo, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { Speaker } from '@/layout/Speaker';
import { fold, plainText } from '@/layout/text';
import { useTitle } from '@/layout/useTitle';
import { cx } from '@/lib/cx';
import type { Item, Phrase, Word } from '@/types';
import { hasPicture, Picture } from '@/ui/Picture';
import { Stork } from '@/ui/Stork';

type Kind = 'word' | 'phrase';

/** Everything learnt so far except the drills, weakest first. */
export function WordsPage() {
  const course = useCourse();
  const { progress } = useProgress();
  const [kind, setKind] = useState<Kind>('word');
  const [search, setSearch] = useState('');
  const query = fold(useDeferredValue(search));
  useTitle('My words');

  const learnt = useMemo(
    () =>
      course.items
        .filter((item): item is Word | Phrase => item.kind !== 'drill' && !!progress.items[item.id])
        .map((item) => ({
          item,
          strength: progress.items[item.id]?.strength ?? 0,
          key: `${fold(item.lt)} ${fold(item.en)}`,
        }))
        .sort((a, b) => a.strength - b.strength),
    [course, progress.items],
  );
  const found = learnt.filter(({ key }) => key.includes(query));
  const shown = found.filter(({ item }) => item.kind === kind);
  const total = (of: Kind) => found.filter(({ item }) => item.kind === of).length;

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col gap-[18px] px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-[2.1rem] leading-[1.1] font-extrabold">My words</h1>
      {learnt.length === 0 ? (
        <Empty />
      ) : (
        <>
          <input
            type="search"
            aria-label="Search your words"
            placeholder="Search"
            autoComplete="off"
            autoCapitalize="none"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-h-[50px] w-full min-w-0 rounded-2xl border-2 border-line bg-panel px-4 placeholder:text-muted focus:border-baltic"
          />
          <div className="flex flex-wrap gap-2.5">
            <Filter on={kind === 'word'} onPress={() => setKind('word')}>
              Words {total('word')}
            </Filter>
            <Filter on={kind === 'phrase'} onPress={() => setKind('phrase')}>
              Phrases {total('phrase')}
            </Filter>
          </div>
          <p role="status" className="text-muted">
            {shown.length
              ? 'Weakest first, so you see what to practise.'
              : query
                ? `No ${kind}s match “${search.trim()}”.`
                : `No ${kind}s learnt yet.`}
          </p>
          <ul>
            {shown.map(({ item, strength }) => (
              <Row key={item.id} item={item} strength={strength} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Empty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <Stork />
      <p className="max-w-xs text-lg leading-snug text-muted">
        Your words will collect here. Finish a lesson and come back.
      </p>
    </div>
  );
}

function Filter({ on, onPress, children }: { on: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPress}
      className={cx(
        'min-h-[46px] rounded-full border-2 px-[18px] font-semibold',
        on ? 'border-baltic bg-pick text-pick-ink' : 'border-line bg-panel',
      )}
    >
      {children}
    </button>
  );
}

function Row({ item, strength }: { item: Item; strength: number }) {
  const [played, setPlayed] = useState(false);
  const more = useSound().saysMore(item.id);
  const text = plainText(item);
  return (
    <li className="flex items-center gap-3.5 border-b-2 border-line py-[11px] [contain-intrinsic-size:auto_84px] [content-visibility:auto]">
      {item.kind === 'word' && (
        <span
          aria-hidden="true"
          className="grid size-[58px] flex-none place-items-center rounded-2xl bg-soft text-2xl font-bold text-muted"
        >
          {hasPicture(item.id) ? <Picture itemId={item.id} className="size-11" /> : text[0]?.toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1 wrap-break-word">
        <b lang="lt" className="text-[1.1875rem] leading-tight">
          {text}
        </b>
        <p className="leading-snug text-muted">{item.en}</p>
        <Strength value={strength} />
        {/* Some clips say the word inside a short sentence. */}
        {played && more && (
          <p role="status" className="mt-1.5 text-[0.9375rem]">
            You heard: <span lang="lt">{more.says}</span> ({more.meaning})
          </p>
        )}
      </div>
      <Speaker itemId={item.id} text={text} onPlayed={() => setPlayed(true)} />
    </li>
  );
}

function Strength({ value }: { value: number }) {
  return (
    <div role="img" aria-label={`Strength ${value} of 5`} className="mt-1.5 flex gap-1">
      {[1, 2, 3, 4, 5].map((step) => (
        <span key={step} className={cx('h-[7px] w-5 rounded', step <= value ? 'bg-amber' : 'bg-used')} />
      ))}
    </div>
  );
}
