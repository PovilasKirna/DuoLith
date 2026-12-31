import { Link } from '@tanstack/react-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { useCourse, useProgress, useSound } from '@/app/services';
import { isKnown, strengthOf } from '@/engine/progress';
import { fold } from '@/engine/text';
import { isTraining } from '@/engine/training';
import { Speaker } from '@/layout/Speaker';
import { useTitle } from '@/layout/useTitle';
import type { Phrase, Word } from '@/types';
import { Input } from '@/ui/Input';
import { Stork } from '@/ui/Stork';
import { Toggle } from '@/ui/Toggle';
import { Strength } from './Strength';
import { WordPicture } from './WordPicture';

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
        .filter((item): item is Word | Phrase => !isTraining(item) && !!progress.items[item.id])
        .map((item) => ({
          item,
          strength: strengthOf(progress.items, item.id) ?? 0,
          known: isKnown(progress.items, item.id),
          key: `${fold(item.lt)} ${fold(item.en)}`,
        }))
        .sort((a, b) => Number(a.known) - Number(b.known) || a.strength - b.strength),
    [course, progress.items],
  );
  const found = learnt.filter(({ key }) => key.includes(query));
  const shown = found.filter(({ item }) => item.kind === kind);
  const total = (of: Kind) => found.filter(({ item }) => item.kind === of).length;

  return (
    <div className="mx-auto flex w-full max-w-[620px] flex-1 flex-col gap-[18px] px-[20px] pt-[26px] pb-8 lg:px-0">
      <h1 className="text-3xl leading-[1.1] font-extrabold">My words</h1>
      {learnt.length === 0 ? (
        <Empty />
      ) : (
        <>
          <Input
            type="search"
            aria-label="Search your words"
            placeholder="Search"
            autoComplete="off"
            autoCapitalize="none"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="flex flex-wrap gap-2.5">
            <Toggle pressed={kind === 'word'} onClick={() => setKind('word')}>
              Words {total('word')}
            </Toggle>
            <Toggle pressed={kind === 'phrase'} onClick={() => setKind('phrase')}>
              Phrases {total('phrase')}
            </Toggle>
          </div>
          <p role="status" className="text-muted">
            {shown.length
              ? 'Weakest first, so you see what to practise.'
              : query
                ? `No ${kind}s match “${search.trim()}”.`
                : `No ${kind}s learnt yet.`}
          </p>
          <ul>
            {shown.map(({ item, strength, known }) => (
              <Row key={item.id} item={item} strength={known ? null : strength} />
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

/** @param strength Null when they said that they know it. */
function Row({ item, strength }: { item: Word | Phrase; strength: number | null }) {
  const [played, setPlayed] = useState(false);
  const more = useSound().saysMore(item.id);
  const about = (
    <span className="min-w-0 flex-1 wrap-break-word">
      <b lang="lt" className="block text-lg leading-tight">
        {item.lt}
      </b>
      <span className="mb-1.5 block leading-snug text-muted">{item.en}</span>
      {strength === null ? (
        <span className="text-sm font-semibold text-muted">You know it</span>
      ) : (
        <Strength value={strength} />
      )}
    </span>
  );
  return (
    <li className="border-b-2 border-line py-[11px] [contain-intrinsic-size:auto_84px] [content-visibility:auto]">
      <div className="flex items-center gap-3.5">
        {item.kind === 'word' ? (
          <Link
            to="/words/$wordId"
            params={{ wordId: item.id }}
            className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl"
          >
            <WordPicture word={item} />
            {about}
          </Link>
        ) : (
          about
        )}
        <Speaker itemId={item.id} text={item.lt} onPlayed={() => setPlayed(true)} />
      </div>
      {/* Some clips say the word inside a short sentence. */}
      {played && more && (
        <p role="status" className="mt-1.5 text-sm">
          You heard: <span lang="lt">{more.says}</span> ({more.meaning})
        </p>
      )}
    </li>
  );
}
