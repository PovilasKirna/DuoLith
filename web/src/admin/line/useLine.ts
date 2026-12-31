import { useCallback, useEffect, useState } from 'react';
import {
  allowWord,
  changeLine,
  type LineAnswer,
  type LineToEdit,
  PanelClosed,
  readLine,
  takeOutLine,
  type WrittenLine,
} from '@/api/admin';
import { useCheck } from '../CheckData';
import { useAdmin } from '../useAdmin';
import { findUnsaved, keepUnsaved, type Unsaved } from './unsaved';
import { isSame } from './written';

const FAILED = 'That didn’t work, and nothing was saved. Try again.';

/** What someone asked for. After a conflict, it can be asked again. */
type Action = { kind: 'save'; isHeld: boolean } | { kind: 'take-out'; isOut: boolean };

/** One line of the draft, what someone is writing for it, and saving that. */
export function useLine(id: string) {
  const { me, close } = useAdmin();
  const { reload } = useCheck();
  const [line, setLine] = useState<LineToEdit | 'failed' | 'unknown' | null>(null);
  const [unsaved, setUnsaved] = useState<Unsaved | null>(() => findUnsaved(me.learner, id));
  const [conflict, setConflict] = useState<{ line: LineToEdit; action: Action } | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [news, setNews] = useState('');
  /** Goes up when the dictionary has learned a word. */
  const [words, setWords] = useState(0);

  const load = useCallback(
    () =>
      readLine(id).then(
        (found) => setLine(found ?? 'unknown'),
        (error) => {
          if (error instanceof PanelClosed) close(error.why);
          else setLine('failed');
        },
      ),
    [id, close],
  );
  useEffect(() => void load(), [load]);
  useEffect(() => keepUnsaved(me.learner, id, unsaved), [me.learner, id, unsaved]);

  // It's gone with the tab, so the browser asks first.
  const isUnsaved = !!unsaved;
  useEffect(() => {
    if (!isUnsaved) return;
    const stay = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [isUnsaved]);

  const saved = line === 'failed' || line === 'unknown' ? null : line;

  function write(written: WrittenLine) {
    if (!saved) return;
    setNews('');
    setUnsaved(
      isSame(written, saved.written) ? null : { version: unsaved?.version ?? saved.version, written },
    );
  }

  async function run(ask: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    setNews('');
    try {
      await ask();
    } catch (error) {
      if (error instanceof PanelClosed) close(error.why);
      else setProblem(FAILED);
    } finally {
      setBusy(false);
    }
  }

  /** The lists show the change too. It's saved already, so it doesn't matter when that fails. */
  const refresh = () =>
    reload().catch((error) => {
      if (error instanceof PanelClosed) close(error.why);
    });

  function accept(answer: LineAnswer, action: Action, done: (line: LineToEdit) => void) {
    if (answer.outcome === 'off') return setLine((now) => (isLine(now) ? { ...now, editing: 'off' } : now));
    if (answer.outcome === 'changed-since') return setConflict({ line: answer.line, action });
    setConflict(null);
    setLine(answer.line);
    done(answer.line);
    void refresh();
  }

  const current = unsaved?.written ?? saved?.written;
  const save = (version: number, isHeld: boolean) =>
    run(async () => {
      if (!current) return;
      accept(await changeLine(id, version, current, isHeld), { kind: 'save', isHeld }, (after) => {
        setUnsaved(null);
        setNews(newsAfter(after));
      });
    });

  const takeOut = (version: number, isOut: boolean) =>
    run(async () => {
      accept(await takeOutLine(id, version, isOut), { kind: 'take-out', isOut }, (after) => {
        // A text that someone started from an older version hasn't seen what came between. Saving it has to say so.
        setUnsaved((now) => (now?.version === version ? { ...now, version: after.version } : now));
        setNews(
          isOut
            ? 'It’s out of the course. Learners have it until the next release.'
            : 'It’s back in the course.',
        );
      });
    });

  return {
    line,
    load,
    isBusy,
    problem,
    news,
    words,
    /** As it's on the screen. */
    written: current,
    isUnsaved,
    write,
    save: (isHeld: boolean) => saved && save(unsaved?.version ?? saved.version, isHeld),
    undo: () => setUnsaved(null),
    takeOut: (isOut: boolean) => saved && takeOut(saved.version, isOut),
    allow: (word: string) =>
      run(async () => {
        if (!(await allowWord(word)))
          return setLine((now) => (isLine(now) ? { ...now, editing: 'off' } : now));
        setWords((now) => now + 1);
        setNews(`The dictionary has “${word}” now.`);
        await Promise.all([load(), refresh()]);
      }),
    conflict,
    leaveConflict: () => setConflict(null),
    /** Asks for the same again, over what the other one did. */
    insist: () => {
      if (!conflict) return;
      const { line, action } = conflict;
      return action.kind === 'save' ? save(line.version, action.isHeld) : takeOut(line.version, action.isOut);
    },
    takeTheirs: () => {
      if (!conflict) return;
      setLine(conflict.line);
      setUnsaved(null);
      setConflict(null);
      void refresh();
    },
  };
}

export type LineEditing = ReturnType<typeof useLine>;

const isLine = (line: LineToEdit | string | null): line is LineToEdit => !!line && typeof line !== 'string';

function newsAfter({ isHeld, problems }: LineToEdit) {
  if (isHeld) return 'Saved. The next release leaves this line as learners have it now.';
  if (problems.length) return 'Saved, but nobody can release the course until its problem is solved.';
  return 'Saved. Learners get it with the next release.';
}
