import { Link } from '@tanstack/react-router';
import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { Recording } from '@/api/admin';
import { useSound } from '@/app/services';
import { useLessonKeys } from '@/exercises/keys';
import { PageFooter } from '@/layout/Frame';
import { useIsWide } from '@/layout/useMedia';
import { useTitle } from '@/layout/useTitle';
import { Button, Buttons } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Problem } from '@/ui/Problem';
import { ProgressBar } from '@/ui/ProgressBar';
import { AdminHeader } from './AdminFrame';
import { useCheck, WaitingNotice } from './CheckData';
import { TopicSelect, useChoice } from './ChoiceFields';
import type { Subject } from './checkbook';
import { type Choice, chosen, entriesIn, goOnAfter } from './choice';
import { type Entry, isTalk } from './entries';
import { NoteDialog } from './NoteDialog';
import { TalkShown } from './TalkShown';
import { useAdmin } from './useAdmin';
import { capital, inWords, kindOf, oldInWords, saidBy, voiceName, wrongWords } from './words';

const LOAD_AHEAD = 3;

/** One line after the other: is the Lithuanian right, and does it sound right? */
export function CheckPage() {
  const choice = useChoice();
  const [round, setRound] = useState(0);
  useTitle('Check');
  return (
    <Listening
      key={`${round} ${JSON.stringify(choice)}`}
      choice={choice}
      onAgain={() => setRound(round + 1)}
    />
  );
}

/** What was just found wrong. It can still be explained or taken back, while the next line is there already. */
type Found = {
  entry: Entry;
  recording: Recording | null;
  subject: Subject;
  ids: string[];
  note?: string;
  place: number;
};

function Listening({ choice, onAgain }: { choice: Choice; onAgain: () => void }) {
  const { entries, topics, book, said, noteChosen } = useCheck();
  // Fixed from the start. Otherwise a line would be gone as soon as it's checked, and nobody could go back to it.
  const [queue] = useState(() => {
    // A line of a talk without a recording has nothing to say something about.
    const found = chosen({ entries, topics }, choice, said).filter(
      (one) => one.about !== 'sound' || said.heardIn(one),
    );
    return choice.show ? found : goOnAfter({ entries, topics }, found, said.lastLineId);
  });
  const [place, setPlace] = useState(0);
  const [found, setFound] = useState<Found | null>(null);
  const [isNoting, setNoting] = useState(false);
  const wide = useIsWide();
  const id = useId();
  // A recording can have been made since. Then the line has a sound now.
  const entry = entries.find(({ id }) => id === queue[place]?.id) ?? queue[place];

  const goOn = () => {
    // Two lines can share a recording, so checking one can finish another that comes later.
    const { stateOf } = book.getSnapshot();
    const isDone = (one?: Entry) => !choice.show && !!one && !stateOf(one).isLeft;
    let next = place + 1;
    while (isDone(queue[next])) next++;
    setPlace(next);
  };
  const checkRight = (one: Entry, recording: Recording | null) => {
    book.check(one, { text: { isRight: true }, sound: { isRight: true } }, recording);
    if (recording && recording !== one.recording) noteChosen(one, recording);
    setFound(null);
    goOn();
  };
  const checkWrong = (one: Entry, recording: Recording | null, subject: Subject) => {
    const ids = book.check(one, { [subject]: { isRight: false } }, recording);
    setFound({ entry: one, recording, subject, ids, place });
    goOn();
  };
  const undo = ({ ids, place: before }: Found) => {
    book.takeBack(ids);
    setFound(null);
    setPlace(before);
  };
  const addNote = (note: string) => {
    setNoting(false);
    if (!found) return;
    const ids = book.check(found.entry, { [found.subject]: { isRight: false, note } }, found.recording);
    book.takeBack(found.ids);
    setFound({ ...found, ids, note });
  };

  // Going through what's left counts all of the topic, and anything else only what was asked for.
  const all = entriesIn({ entries, topics }, choice);
  const [done, total] =
    choice.show || choice.words
      ? [Math.min(place + 1, queue.length), queue.length]
      : [all.filter((one) => !said.stateOf(one).isLeft).length, all.length];
  const count = `${done.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')}`;

  return (
    <div className="flex flex-1 flex-col gap-4.5 px-5 pt-4 lg:gap-6 lg:px-8 lg:pt-7.5 short:gap-3">
      <AdminHeader title="Check" detail="Is the Lithuanian right, and does it sound right?">
        {wide && (
          <label htmlFor={id} className="flex items-center gap-2.5 font-semibold">
            What
            <TopicSelect id={id} page="/admin/check" className="w-72 font-normal" />
          </label>
        )}
        <Button asChild variant="secondary" size={wide ? 'side' : 'icon'}>
          <Link to="/admin/check/list" search={choice} aria-label="All lines">
            <Icon name="list" size={22} />
            {wide && 'All lines'}
          </Link>
        </Button>
      </AdminHeader>
      <div className="flex items-center gap-4">
        <ProgressBar className="h-3 flex-1" label="Checked" value={done} max={total || 1} />
        <b>{count}</b>
      </div>
      <WaitingNotice />
      {found && <FoundWrong found={found} onNote={() => setNoting(true)} onUndo={() => undo(found)} />}
      {entry ? (
        <OneEntry
          key={place}
          entry={entry}
          ahead={queue.slice(place + 1, place + 1 + LOAD_AHEAD)}
          onRight={(recording) => checkRight(entry, recording)}
          onWrong={(subject, recording) => checkWrong(entry, recording, subject)}
          onSkip={goOn}
          onBack={() => setPlace(Math.max(0, place - 1))}
        />
      ) : (
        <TheEnd
          choice={choice}
          skipped={choice.show ? 0 : queue.filter((one) => said.stateOf(one).isLeft).length}
          onAgain={onAgain}
        />
      )}
      {found && isNoting && (
        <NoteDialog
          line={found.entry}
          title={`Why is the ${found.subject} wrong?`}
          first={found.note}
          onSave={addNote}
          onClose={() => setNoting(false)}
        />
      )}
    </div>
  );
}

function FoundWrong({ found, onNote, onUndo }: { found: Found; onNote: () => void; onUndo: () => void }) {
  const { entry, subject, note } = found;
  const { me } = useAdmin();
  const wide = useIsWide();
  return (
    <div className="mx-auto flex w-full max-w-155 items-center gap-3 rounded-2xl bg-soft px-4 py-1.5 tiny:gap-1 tiny:px-3 text-sm">
      <p role="status" className="min-w-0 flex-1">
        <b lang={isTalk(entry) ? undefined : 'lt'} className="block truncate">
          {isTalk(entry) ? entry.en : entry.lt}
        </b>{' '}
        <span className="block truncate">
          {capital(wrongWords[subject])}
          {note && `: ${note}`}
        </span>
      </p>
      {/* A phone has no room for it. There, the list leads to the line. */}
      {wide && subject === 'text' && me.rights.includes('edit-course') && (
        <Button asChild variant="link" size="sm" className="shrink-0">
          <Link to="/admin/course/line/$lineId" params={{ lineId: entry.lineId }}>
            Correct it
          </Link>
        </Button>
      )}
      <Button variant="link" size="sm" className="shrink-0" onClick={onNote}>
        {note ? 'Change the note' : 'Add a note'}
      </Button>
      <Button variant="link" size="sm" className="shrink-0" onClick={onUndo}>
        Undo
      </Button>
    </div>
  );
}

type OneEntryProps = {
  entry: Entry;
  /** Their recordings are loaded already, so that they play at once. */
  ahead: Entry[];
  onRight: (heard: Recording | null) => void;
  onWrong: (subject: Subject, heard: Recording | null) => void;
  onSkip: () => void;
  onBack: () => void;
};

/** Keys that a focused button or list uses itself. */
const OWN_KEYS = ['Enter', ' ', 'ArrowLeft'];

function OneEntry({ entry, ahead, onRight, onWrong, onSkip, onBack }: OneEntryProps) {
  const { topics, said } = useCheck();
  const sound = useSound();
  const wide = useIsWide();
  const heading = useRef<HTMLHeadingElement>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const presses = useRef(0);
  const [problem, setProblem] = useState<string | null>(null);
  const recording = said.heardIn(entry);
  const hasText = entry.about !== 'sound';
  const isNew = !!recording && recording !== entry.recording;
  const state = said.stateOf(entry);
  const old = entry.recording ? oldInWords(said.soundOf(entry.recording.hash)) : null;
  const topic = topics.find(({ id }) => id === entry.topicId);

  async function play() {
    if (!recording) return;
    const mine = ++presses.current;
    const isPlayed = await sound.playFile(recording.hash);
    // One that a newer press has cut off says nothing about whether there was a sound.
    if (mine !== presses.current) return;
    if (isPlayed) {
      setHeard(recording.hash);
      setProblem(null);
      // Before the first tap on the page, browsers refuse to play. That isn't a problem with the sound.
    } else if (navigator.userActivation?.hasBeenActive !== false) {
      setProblem('The sound didn’t load. Press the speaker to try again.');
    }
  }
  const start = useEffectEvent(() => {
    void play();
    sound.preloadFiles(ahead.flatMap((one) => said.heardIn(one)?.hash ?? []));
    // So that Enter and Space mean the line, and not the button that was pressed for the last one.
    heading.current?.focus({ preventScroll: true });
  });
  const stop = useEffectEvent(() => sound.stop());
  useEffect(() => {
    start();
    return () => stop();
  }, []);

  function sayRight() {
    if (!recording || heard === recording.hash) return onRight(recording);
    setProblem('Listen to it first.');
    void play();
  }

  useLessonKeys((event, inField) => {
    const { target, key, repeat } = event;
    if (inField || repeat || (target instanceof Element && target.closest('select, [role=menu]'))) return;
    const isOnControl = target instanceof Element && !!target.closest('button, a');
    if (isOnControl && OWN_KEYS.includes(key)) return;
    const press = {
      ' ': play,
      Enter: sayRight,
      t: hasText ? () => onWrong('text', recording) : undefined,
      s: recording ? () => onWrong('sound', recording) : undefined,
      k: onSkip,
      ArrowLeft: onBack,
    }[key.length === 1 ? key.toLowerCase() : key];
    if (!press) return;
    event.preventDefault();
    void press();
  });

  const skip = (
    <Button variant={wide ? 'secondary' : 'link'} size={wide ? 'half' : undefined} onClick={onSkip}>
      Skip
    </Button>
  );

  return (
    <div className="mx-auto flex w-full max-w-155 flex-1 flex-col gap-7 short:gap-3">
      <div className="flex flex-1 flex-col items-center justify-center gap-4.5 text-center short:gap-2.5">
        {recording ? (
          <Button
            variant="info"
            size="icon-xl"
            onClick={(event) => {
              void play();
              // After a click, Enter should mean the line again. After a key, the focus stays where it is.
              if (event.detail) heading.current?.focus({ preventScroll: true });
            }}
          >
            <span className="sr-only">
              Listen to <span lang="lt">{entry.lt}</span>
            </span>
            <Icon name="vol" size={54} />
          </Button>
        ) : (
          entry.about !== 'text' && <p className="text-muted">This line has no sound yet.</p>
        )}
        <h2
          ref={heading}
          tabIndex={-1}
          lang={isTalk(entry) ? undefined : 'lt'}
          className="text-balance text-3xl leading-tight font-bold wrap-anywhere outline-none tiny:text-2xl"
        >
          {isTalk(entry) ? entry.en : entry.lt}
        </h2>
        {entry.talk ? (
          <div className="w-full max-w-lg">
            <TalkShown {...entry.talk} />
          </div>
        ) : (
          <p className="text-balance text-xl leading-snug">{entry.en}</p>
        )}
        <p className="text-sm text-muted">
          {kindOf(entry)}
          {topic && (
            <>
              {' in “'}
              <span lang="lt">{topic.name}</span>”
            </>
          )}
          {isTalk(entry) && <span className="block">Each line comes later for its sound.</span>}
          {recording && !recording.says && (
            <span className="block">Said by {voiceName(recording.voice)}</span>
          )}
          {recording?.says && (
            <span className="block">
              {voiceName(recording.voice)} says: <span lang="lt">{recording.says}</span>
            </span>
          )}
          {isNew && !state.sound && (
            <span className="block font-semibold">It’s new, so learners don’t hear it yet.</span>
          )}
          {isNew && old && <span className="block">{old}</span>}
        </p>
        {(state.text || state.sound) && (
          <Said by={saidBy(state)}>
            {inWords(state, isNew ? 'a new one' : recording ? 'the usual one' : 'nothing', entry.about)}
          </Said>
        )}
      </div>
      <Always>
        {problem && <Problem>{problem}</Problem>}
        <Buttons>
          {!wide && skip}
          <div className="flex gap-3 tiny:gap-2">
            {wide && skip}
            {hasText && (
              <Button variant="secondary" size="half" onClick={() => onWrong('text', recording)}>
                Text is wrong
              </Button>
            )}
            {recording && (
              <Button variant="secondary" size="half" onClick={() => onWrong('sound', recording)}>
                Sound is wrong
              </Button>
            )}
          </div>
          <Button onClick={sayRight}>
            <Icon name="check" size={22} weight={3} />
            {!hasText ? 'The sound is right' : recording ? 'Both are right' : 'The text is right'}
          </Button>
        </Buttons>
        {wide && <Keys hasText={hasText} hasSound={!!recording} />}
      </Always>
    </div>
  );
}

/** The buttons are always in view, however long the line is. In a very low window there's no room for that. */
const Always = ({ children }: { children: ReactNode }) => (
  <PageFooter className="flex flex-col gap-4 lg:-mx-5 lg:px-5 short:pt-2 short:pb-4">{children}</PageFooter>
);

function Said({ by, children }: { by: string | null; children: string }) {
  return (
    <p className="rounded-xl bg-soft px-3 py-1.5 text-sm wrap-anywhere">
      {children}
      {by && <span className="text-muted"> ({by})</span>}
    </p>
  );
}

function Keys({ hasText, hasSound }: { hasText: boolean; hasSound: boolean }) {
  const key = (name: string, does: ReactNode) => (
    <span>
      <kbd className="rounded-lg border-2 border-line px-1.5 font-sans font-semibold">{name}</kbd> {does}
    </span>
  );
  return (
    <p className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted">
      {hasSound && key('Space', 'hear it')}
      {key('Enter', !hasText ? 'sound is right' : hasSound ? 'both right' : 'text is right')}
      {hasText && key('T', 'text')}
      {hasSound && key('S', 'sound')}
      {key('K', 'skip')}
      {key('←', 'back')}
    </p>
  );
}

function TheEnd({ choice, skipped, onAgain }: { choice: Choice; skipped: number; onAgain: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mx-auto flex w-full max-w-155 flex-1 flex-col gap-7">
      <div className="my-auto flex flex-col gap-3 text-center">
        <h2 ref={heading} tabIndex={-1} className="text-balance text-3xl font-bold outline-none">
          {skipped ? 'That was the last one' : 'That’s all of them'}
        </h2>
        <p className="text-balance text-lg text-muted">
          {skipped
            ? `You skipped ${skipped === 1 ? 'one' : skipped}.`
            : 'There’s nothing left to check here.'}
        </p>
      </div>
      <Always>
        <Buttons>
          <Button asChild variant={skipped ? 'secondary' : 'default'}>
            <Link to="/admin/check/list" search={{ ...choice, show: choice.show ?? 'all' }}>
              See the list
            </Link>
          </Button>
          {skipped > 0 && <Button onClick={onAgain}>Check the skipped ones</Button>}
        </Buttons>
      </Always>
    </div>
  );
}
