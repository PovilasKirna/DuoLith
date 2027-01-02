import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';
import {
  type AdminTopic,
  addLine,
  allowWord,
  type LineToEdit,
  NotAccepted,
  PanelClosed,
  type WrittenLine,
} from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/ui/Button';
import { Select } from '@/ui/Select';
import { Toggle } from '@/ui/Toggle';
import { useCheck } from '../CheckData';
import { readCourseSearch } from '../courseSearch';
import { Field } from '../Field';
import { useAdmin } from '../useAdmin';
import { Finished } from './Finished';
import { LineFields } from './LineFields';
import { LineLayout, Messages, Notice, Unchecked } from './LineLayout';
import { LineProblems } from './LineProblems';
import { placeFor, placesIn, readPlace } from './places';
import { EMPTY_TALK } from './talk';
import { findUnsaved, keepUnsaved, type Unsaved } from './unsaved';
import { usePreview } from './usePreview';
import { useStayOnPage } from './useStayOnPage';
import { isFilledIn, isSame, replaceWord } from './written';

type Kind = WrittenLine['kind'];
const KINDS: Record<Kind, string> = {
  word: 'Word',
  phrase: 'Phrase',
  frame: 'Ending drill',
  drill: 'Drill with your own choices',
  table: 'Table of a verb',
  pair: 'Who and whom',
  number: 'Price, time or number',
  talk: 'Short talk',
};
/** What was written as another kind of line, for someone who goes back to it. */
type Others = { lines: Partial<Record<Kind, WrittenLine>>; lt: string; en: string };
const NO_OTHERS: Others = { lines: {}, lt: '', en: '' };
const EMPTY: { [K in Kind]: Extract<WrittenLine, { kind: K }> } = {
  word: { kind: 'word', lt: '', en: '', syllables: null },
  phrase: { kind: 'phrase', lt: '', en: '', alternatives: [], decoys: [] },
  frame: { kind: 'frame', frame: '{^:acc}.', rule: '', avoid: [], en: '' },
  drill: {
    ...{ kind: 'drill', lt: '', en: '', tip: '' },
    options: [
      { text: '', name: null },
      { text: '', name: null },
    ],
  },
  table: { kind: 'table', lt: '', en: '', form: 'prs' },
  pair: { kind: 'pair', lt: '', en: '', who: '', whom: '' },
  number: { kind: 'number', lt: '', en: '', shows: '' },
  talk: EMPTY_TALK,
};
type Draft = Unsaved & { others?: Partial<Others> };
/** The rules only need an id that no line has. */
const NEW = 'new-line';
// The answer can get lost after the line was added.
const FAILED = 'That didn’t work. Look at the lesson before you try again: the line may be there.';
const NOT_ALLOWED = 'That didn’t work. Try again.';
const REFUSED = 'The server can’t save a line like this. Check that nothing is empty.';

/** Writes a new line for a lesson, or for its Practice sentences. */
export function NewLinePage() {
  const { topics } = useCheck();
  const search = readCourseSearch(useSearch({ strict: false }));
  const topic = topics.find(({ id }) => id === search.topic);
  useTitle('Add a line');
  return topic?.lessons.length ? <NewLine key={topic.id} topic={topic} /> : <NotFoundPage as="div" />;
}

function NewLine({ topic }: { topic: AdminTopic }) {
  const wide = useIsWide();
  const id = useId();
  const navigate = useNavigate();
  const { me, close } = useAdmin();
  const { reload, ...course } = useCheck();
  const [editing, setEditing] = useState<LineToEdit['editing']>(course.editing);
  const key = `${NEW}-${topic.id}`;
  const [draft, setDraft] = useState<Draft>(
    () => findUnsaved(me.learner, key) ?? { version: 0, written: EMPTY.phrase },
  );
  const { written } = draft;
  const others = { ...NO_OTHERS, ...draft.others };
  const place = placeFor(written.kind, draft.place ?? 'lesson-1');
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [words, setWords] = useState(0);
  const empty = EMPTY[written.kind];
  const isUnsaved = [written, ...Object.values(others.lines)].some(
    (line) => line && !isSame(line, EMPTY[line.kind]),
  );
  const { finished, problems, isFailed, isOld } = usePreview(
    { id: NEW, written: empty, finished: null, problems: [] },
    written,
    words,
  );
  useEffect(
    () => keepUnsaved(me.learner, key, isUnsaved ? draft : null),
    [me.learner, key, isUnsaved, draft],
  );
  useStayOnPage(isUnsaved);

  const write = (next: WrittenLine) => {
    setProblem(null);
    setDraft({ ...draft, written: next });
  };
  const changeKind = (kind: Kind) => {
    setProblem(null);
    setDraft({ ...draft, ...asKind(written, kind, others) });
  };

  async function run(ask: () => Promise<void>, failed: string) {
    setBusy(true);
    setProblem(null);
    try {
      await ask();
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(error instanceof NotAccepted ? REFUSED : failed);
    } finally {
      setBusy(false);
    }
  }

  const add = (isHeld: boolean) =>
    run(async () => {
      const answer = await addLine({
        ...{ topicId: topic.id, ...readPlace(place) },
        ...{ line: written, isHeld },
      });
      if (answer.outcome === 'off') return setEditing('off');
      keepUnsaved(me.learner, key, null);
      // The line is saved, so its page can also load the list again when this fails.
      await reload().catch(() => {});
      await navigate({
        ...{ to: '/admin/course/line/$lineId', params: { lineId: answer.line.id } },
        ...{ search: { topic: topic.id }, replace: true },
      });
    }, FAILED);
  const allow = (word: string) =>
    run(async () => {
      if (await allowWord(word)) setWords((now) => now + 1);
      else setEditing('off');
    }, NOT_ALLOWED);

  const isFixed = editing === 'off' || isBusy;
  const canSave = !isFixed && isFilledIn(written);
  const size = wide ? 'side' : 'half';
  return (
    <LineLayout
      title="Add a line"
      heading="Add a line"
      detail="It gets a recording once the text is right."
      topic={topic}
      messages={<Messages problem={problem} />}
      about={
        <>
          <Notice editing={editing} />
          {isFailed && <Unchecked />}
        </>
      }
      buttons={
        <>
          <Button variant="secondary" size={size} disabled={!canSave} onClick={() => add(true)}>
            Not ready yet
          </Button>
          <Button size={size} disabled={!canSave} onClick={() => add(false)}>
            Add it
          </Button>
        </>
      }
      fields={
        <>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-1.5 text-sm font-semibold">What it is</legend>
            {(Object.keys(KINDS) as Kind[]).map((kind) => (
              <Toggle
                key={kind}
                pressed={kind === written.kind}
                disabled={isFixed}
                onClick={() => kind !== written.kind && changeKind(kind)}
              >
                {KINDS[kind]}
              </Toggle>
            ))}
          </fieldset>
          <Field id={`${id}-place`} label="Where it goes">
            <Select
              id={`${id}-place`}
              disabled={isFixed}
              value={place}
              onChange={({ target }) => setDraft({ ...draft, place: target.value })}
            >
              {placesIn(topic, written.kind).map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <LineFields key={written.kind} line={written} onChange={write} isFixed={isFixed} />
        </>
      }
      found={
        <LineProblems
          problems={problems}
          isFixed={isFixed}
          isHeld={false}
          onReplace={(wrong, right) => write(replaceWord(written, wrong, right))}
          onAllow={allow}
        />
      }
      tried={
        <Finished finished={finished} written={written} isOld={isOld} isFixed={isFixed} onChange={write} />
      }
    />
  );
}

/**
 * The same texts as another kind of line. An ending drill has its Lithuanian in parts, and a talk has many texts of its
 * own, so what they don't use waits meanwhile.
 */
function asKind(written: WrittenLine, kind: Kind, others: Others): Pick<Draft, 'written' | 'others'> {
  const lt = written.kind === 'frame' || written.kind === 'talk' ? others.lt : written.lt;
  const en = written.kind === 'talk' ? others.en : written.en;
  const next = { ...EMPTY[kind], ...others.lines[kind] } as WrittenLine;
  return {
    written: next.kind === 'talk' ? next : next.kind === 'frame' ? { ...next, en } : { ...next, lt, en },
    others: { lines: { ...others.lines, [written.kind]: written, [kind]: undefined }, lt, en },
  };
}
