import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useId, useMemo, useState } from 'react';
import {
  type AdminTopic,
  addLines,
  allowWord,
  type LineProblem,
  type LineToEdit,
  NotAccepted,
  PanelClosed,
} from '@/api/admin';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { Button } from '@/ui/Button';
import { hasPicture } from '@/ui/Picture';
import { Select } from '@/ui/Select';
import { TextArea } from '@/ui/TextArea';
import { useCheck } from '../CheckData';
import { readCourseSearch } from '../courseSearch';
import { Field } from '../Field';
import { LineLayout, Messages, Notice } from '../line/LineLayout';
import { LineProblems } from '../line/LineProblems';
import { placesIn, readPlace } from '../line/places';
import { findInTab, keepInTab } from '../line/unsaved';
import { useStayOnPage } from '../line/useStayOnPage';
import { useAdmin } from '../useAdmin';
import { HowToWrite } from './HowToWrite';
import { ListRead } from './ListRead';
import { MOST_LINES, readList, replaceInList } from './readList';
import { useListPreview } from './useListPreview';

const FAILED = 'That didn’t work. Try again. What’s there already isn’t added twice.';
const REFUSED = 'The server can’t save a list like this.';
const NOT_POSSIBLE = 'Someone has changed the topic in the meantime. Look where the lines go now.';

type Draft = { text: string; place: string };

/** Puts many lines into a topic at once, from a list that someone pastes. */
export function ManyLinesPage() {
  const { topics } = useCheck();
  const search = readCourseSearch(useSearch({ strict: false }));
  const topic = topics.find(({ id }) => id === search.topic);
  useTitle('Add many lines');
  return topic?.lessons.length ? <ManyLines key={topic.id} topic={topic} /> : <NotFoundPage as="div" />;
}

function ManyLines({ topic }: { topic: AdminTopic }) {
  const wide = useIsWide();
  const id = useId();
  const navigate = useNavigate();
  const { me, close } = useAdmin();
  const { reload, ...course } = useCheck();
  const [editing, setEditing] = useState<LineToEdit['editing']>(course.editing);
  const name = `gandrius-list-${me.learner}-${topic.id}`;
  const [{ text, place: chosen }, setDraft] = useState<Draft>(() => {
    const kept = findInTab<Draft>(name);
    return { text: `${kept?.text ?? ''}`, place: `${kept?.place}` };
  });
  // The topic can lose a lesson, also while someone is on this page.
  const place = placesIn(topic).some(({ value }) => value === chosen) ? chosen : 'lesson-1';
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [words, setWords] = useState(0);
  const isUnsaved = !!text.trim();
  useEffect(() => keepInTab(name, isUnsaved ? { text, place } : null), [name, isUnsaved, text, place]);
  useStayOnPage(isUnsaved);

  const pictures = useMemo(
    () => course.lines.filter(({ id, kind }) => kind === 'word' && hasPicture(id)),
    [course.lines],
  );
  const read = useMemo(
    () => readList(text, readPlace(place), topic.lessons.length, pictures),
    [text, place, topic.lessons.length, pictures],
  );
  const readable = read.filter(({ line }) => line);
  const lines = readable.flatMap(({ line, place }) => (line ? { ...place, line } : []));
  const isTooLong = lines.length > MOST_LINES;
  const { found, isFailed } = useListPreview(topic.id, isTooLong ? [] : lines, words, showNow);
  const number = lines.filter((_, at) => found[at]?.isNew !== false).length;
  const isReadable = lines.length === read.length;

  /** The list stays. Only the lessons that it goes into are read again. */
  async function showNow() {
    setProblem(NOT_POSSIBLE);
    await reload().catch((error) => {
      if (error instanceof PanelClosed) close(error.why);
    });
  }

  const write = (next: string) => {
    setProblem(null);
    setDraft({ text: next, place });
  };

  async function run(ask: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await ask();
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(error instanceof NotAccepted ? REFUSED : FAILED);
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      const answer = await addLines(topic.id, lines);
      if (answer === 'editing-off') return setEditing('off');
      if (answer !== 'added') return showNow();
      keepInTab(name, null);
      // The lines are saved, so it doesn't matter when this fails.
      await reload().catch(() => {});
      await navigate({ to: '/admin/course', search: { topic: topic.id } });
    });
  const allow = (word: string) =>
    run(async () => {
      if (await allowWord(word)) setWords((now) => now + 1);
      else setEditing('off');
    });

  const isFixed = editing === 'off' || isBusy;
  return (
    <LineLayout
      title="Add many lines"
      heading="Add many lines"
      detail="They wait as “Not ready yet”, so learners don’t get them before you say so."
      topic={topic}
      messages={<Messages problem={isTooLong ? `At most ${MOST_LINES} lines at once.` : problem} />}
      about={
        <>
          <Notice editing={editing} />
          {isFailed && (
            <p className="text-muted">The list couldn’t be checked just now. You can still add it.</p>
          )}
        </>
      }
      buttons={
        <Button
          size={wide ? 'side' : 'half'}
          disabled={isFixed || !number || !isReadable || isTooLong}
          onClick={add}
        >
          {number === 1 ? 'Add one line' : number ? `Add ${number} lines` : 'Add them'}
        </Button>
      }
      fields={
        <>
          <Field id={`${id}-place`} label="Where lines without a heading go">
            <Select
              id={`${id}-place`}
              disabled={isFixed}
              value={place}
              onChange={({ target }) => setDraft({ text, place: target.value })}
            >
              {placesIn(topic).map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={`${id}-list`} label="The list">
            <TextArea
              id={`${id}-list`}
              rows={wide ? 18 : 10}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              readOnly={isFixed}
              value={text}
              onChange={({ target }) => write(target.value)}
            />
          </Field>
        </>
      }
      found={
        <LineProblems
          problems={unknownWordsIn(found.flatMap((one) => one?.problems ?? []))}
          isFixed={isFixed}
          isHeld
          onReplace={(wrong, right) => write(replaceInList(text, wrong, right))}
          onAllow={allow}
        />
      }
      tried={<ListRead read={read} found={new Map(readable.map(({ number }, at) => [number, found[at]]))} />}
      links={<HowToWrite />}
    />
  );
}

/** Each only once. The other problems stand at their own line. */
const unknownWordsIn = (problems: LineProblem[]) => [
  ...new Map(problems.flatMap((one) => (one.unknownWord ? [[one.unknownWord, one] as const] : []))).values(),
];
