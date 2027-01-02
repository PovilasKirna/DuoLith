import { useId, useState } from 'react';
import type { LinePreview } from '@/api/admin';
import { useJudge } from '@/app/services';
import { englishTiles, lithuanianTiles } from '@/engine/tiles';
import { Tiles } from '@/exercises/Tiles';
import type { Phrase, Reply, Verdict, Word } from '@/types';
import { Button } from '@/ui/Button';
import { Card, CardTitle } from '@/ui/Card';
import { Input } from '@/ui/Input';
import { Toggle } from '@/ui/Toggle';

const WAYS = { tiles: 'Tiles', typing: 'Typing', meaning: 'Meaning' };
type Way = keyof typeof WAYS;

/** The exercises with what's on the screen, also before it's saved. Nothing of it is counted. */
export function TryLine({ item }: { item: LinePreview['finished'] }) {
  const [way, setWay] = useState<Way>('tiles');
  const [turn, setTurn] = useState(0);
  if (item && item.kind !== 'word' && item.kind !== 'phrase') return null;
  // A word has no tiles to put in order.
  const shown = item?.kind === 'word' ? 'typing' : way;
  return (
    <Card>
      <CardTitle>As learners get it</CardTitle>
      {!item && <p className="text-muted">There’s nothing to try until its problem is solved.</p>}
      {item?.kind === 'phrase' && (
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Which exercise</legend>
          {(Object.keys(WAYS) as Way[]).map((one) => (
            <Toggle key={one} pressed={one === way} onClick={() => setWay(one)}>
              {WAYS[one]}
            </Toggle>
          ))}
        </fieldset>
      )}
      {item && (
        <Try
          key={`${shown} ${turn} ${JSON.stringify(item)}`}
          item={item}
          way={shown}
          onAgain={() => setTurn(turn + 1)}
        />
      )}
    </Card>
  );
}

type Props = { item: Word | Phrase; way: Way; onAgain: () => void };

function Try({ item, way, onAgain }: Props) {
  const judge = useJudge();
  const [reply, setReply] = useState<Reply | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const isMeaning = way === 'meaning';
  const mark = (given: string) =>
    isMeaning ? judge.english(given, item) : judge.lithuanian(given, item, { strict: way === 'tiles' });
  const answer = (given: string) => setReply(given.trim() ? { given, mark: () => mark(given) } : null);
  const right = isMeaning ? item.en : item.lt;
  return (
    <form
      className="flex flex-col gap-3.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (reply && !verdict) setVerdict(reply.mark());
      }}
    >
      <p lang={isMeaning ? 'lt' : undefined} className="text-lg leading-snug font-semibold wrap-anywhere">
        {isMeaning ? item.lt : item.en}
      </p>
      {way === 'typing' || item.kind === 'word' ? (
        <TypeIt isFixed={!!verdict} onChange={answer} />
      ) : (
        <TileIt item={item} way={way} verdict={verdict} onChange={answer} />
      )}
      <p role="status" className="leading-snug empty:hidden">
        {verdict && (
          <>
            <b className={verdict.ok ? 'text-right-ink' : 'text-wrong-ink'}>
              {verdict.ok ? 'Right' : 'Wrong'}
            </b>
            {verdict.note && `. ${verdict.note}`}
            {verdict.noteLt && (
              <>
                {' '}
                <span lang="lt">{verdict.noteLt}</span>
              </>
            )}
            {!verdict.ok && !verdict.note && (
              <>
                : it’s <span lang={isMeaning ? undefined : 'lt'}>{right}</span>
              </>
            )}
          </>
        )}
      </p>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted">Try it. Nothing is counted.</p>
        {verdict ? (
          <Button variant="secondary" size="side" onClick={onAgain}>
            Again
          </Button>
        ) : (
          <Button type="submit" variant="secondary" size="side" disabled={!reply}>
            Check it
          </Button>
        )}
      </div>
    </form>
  );
}

function TypeIt({ isFixed, onChange }: { isFixed: boolean; onChange: (given: string) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        Your answer
      </label>
      <Input
        id={id}
        lang="lt"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        readOnly={isFixed}
        onChange={({ target }) => {
          setText(target.value);
          onChange(target.value);
        }}
      />
    </div>
  );
}

type TilesProps = { item: Phrase; way: Way; verdict: Verdict | null; onChange: (given: string) => void };

function TileIt({ item, way, verdict, onChange }: TilesProps) {
  const isMeaning = way === 'meaning';
  const [tiles] = useState(() => (isMeaning ? englishTiles : lithuanianTiles)(item, Math.random));
  return (
    <Tiles
      tiles={tiles}
      lang={isMeaning ? 'en' : 'lt'}
      verdict={verdict}
      onChange={(words) => onChange(words.join(' '))}
    />
  );
}
