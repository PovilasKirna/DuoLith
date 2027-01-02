import {
  type AdminLine,
  type Me,
  type NewCheck,
  PanelClosed,
  type Recording,
  type SavedCheck,
  type WhyClosed,
} from '@/api/admin';
import { type Entry, entriesOf } from './entries';
import type { Waiting, WaitingRoom } from './waiting';

export type Subject = SavedCheck['subject'];
export type LineState = {
  /**
   * What counts for the text, and for the sound that `heardIn` gives. Nothing when nobody has checked it, or when it has
   * changed since.
   */
  text?: SavedCheck;
  sound?: SavedCheck;
  isWrong: boolean;
  /** Still to be checked. A wrong one isn't: it has to be corrected first, and then it's new. */
  isLeft: boolean;
};

export type Snapshot = {
  stateOf(entry: Entry): LineState;
  /** All there is to check of it, so of a talk also the sound of its lines. */
  stateOfLine(line: AdminLine): LineState;
  /**
   * What there is to listen to: the recording that learners hear, or the newest one while they have none or a wrong one.
   */
  heardIn(entry: Entry): Recording | null;
  /** What counts for a recording, also for one that no line plays. */
  soundOf(hash: string): SavedCheck | undefined;
  /** The line that this person checked last, also on another device. */
  lastLineId: string | null;
  /** How many the server doesn't have yet, after trying. */
  waiting: number;
};

/** What was said here also says whether the recording was chosen with it. The server only keeps the choice. */
type Said = SavedCheck & Pick<NewCheck, 'chosenFor' | 'inTalksBy'>;
type Verdict = { isRight: boolean; note?: string };

type Options = {
  me: Pick<Me, 'learner' | 'name'>;
  /** From the server, the newest first. */
  saved: SavedCheck[];
  room: WaitingRoom;
  send: (by: string, checks: NewCheck[], takenBack: string[]) => Promise<unknown>;
  /** What the server has now. */
  read: () => Promise<SavedCheck[]>;
  onClosed: (why: WhyClosed) => void;
};

const MOST_AT_ONCE = 50;

/** Lines with the same words share a recording, and then one check is enough for both. */
const keyOf = (subject: Subject, hash: string, lineId: string) =>
  subject === 'sound' ? `sound ${hash}` : `text ${hash} ${lineId}`;

/** What everyone has said about the lines. A check counts here at once, and is sent when there's a connection. */
export function createCheckbook({ me, saved, room, send, read, onClosed }: Options) {
  const listeners = new Set<() => void>();
  /** The newest first. */
  let checks: Said[] = [];
  /** Those that were made on this page, since it was opened. */
  const made = new Map<string, Said>();
  const takenBack = new Set<string>();
  /**
   * Something was sent that was made in another tab or before a reload, or that had to wait, so others can have been
   * first. Then only the server knows what counts now. It's also asked when only it knows what a choice has changed.
   */
  let isBehind = false;
  let isSending = false;
  let hasFailed = false;
  let snapshot: Snapshot;

  const asSaved = (check: NewCheck): Said => ({
    ...check,
    note: check.note ?? null,
    by: me.name,
    isMine: true,
  });

  /** As on the server, the time says which one counts. Of two at the same time, that's the one that came last. */
  function see(...some: Said[]) {
    const ids = new Set(some.map(({ id }) => id));
    const others = checks.filter(({ id }) => !ids.has(id));
    checks = [...some, ...others].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  /** What the server has, with what it may not have yet: what waits, and what was made here while it answered. */
  function load(all: SavedCheck[]) {
    checks = all;
    const waiting: Said[] = [];
    for (const one of room.list().values()) {
      if ('takenBack' in one) takenBack.add(one.takenBack);
      else if (!made.has(one.check.id)) waiting.unshift(asSaved(one.check));
    }
    see(...waiting, ...[...made.values()].reverse());
    refresh();
  }

  function refresh() {
    const counting = new Map<string, SavedCheck>();
    const valid = checks.filter(({ id }) => !takenBack.has(id));
    for (const check of valid) {
      const key = keyOf(check.subject, check.hash, check.lineId);
      if (!counting.has(key)) counting.set(key, check);
    }
    // The same recording can be right for talks, and not be chosen for the ordinary lines.
    const placeOf = (hash: string, inTalksBy?: string | null) => `${inTalksBy ?? 'everywhere'} ${hash}`;
    const chosenHere = new Set(
      valid.flatMap(({ chosenFor, inTalksBy, hash }) => (chosenFor ? placeOf(hash, inTalksBy) : [])),
    );
    const soundOf = (hash: string) => counting.get(keyOf('sound', hash, ''));
    // The server has the same rule for Claude: IsShown in SoundTools.cs.
    const heardIn = ({ recording, newest }: Entry) =>
      newest && (!recording || soundOf(recording.hash)?.isRight === false) ? newest : recording;
    const stateOf = (entry: Entry): LineState => {
      const recording = heardIn(entry);
      const isAboutText = entry.about !== 'sound';
      const text = isAboutText ? counting.get(keyOf('text', entry.textHash, entry.lineId)) : undefined;
      const heard = recording ? soundOf(recording.hash) : undefined;
      // One that was once right, but isn't what learners hear, still has to be chosen.
      const isToChoose =
        !!heard?.isRight &&
        recording !== entry.recording &&
        !chosenHere.has(placeOf(heard.hash, entry.inTalksBy));
      const sound = isToChoose ? undefined : heard;
      const isWrong = text?.isRight === false || sound?.isRight === false;
      const isLeft = !isWrong && ((isAboutText && !text) || (!!recording && !sound));
      return { text, sound, isWrong, isLeft };
    };
    snapshot = {
      stateOf,
      stateOfLine(line) {
        const states = entriesOf(line).map(stateOf);
        const isWrong = states.some((state) => state.isWrong);
        return {
          text: states[0]?.text,
          sound: states.find(({ sound }) => sound?.isRight === false)?.sound ?? states[0]?.sound,
          isWrong,
          isLeft: !isWrong && states.some((state) => state.isLeft),
        };
      },
      heardIn,
      soundOf,
      lastLineId: valid.find(({ isMine }) => isMine)?.lineId ?? null,
      waiting: hasFailed ? room.list().size : 0,
    };
    for (const listener of listeners) listener();
  }

  /** One request at a time, in the order in which they were made. What fails stays, and is sent again later. */
  async function sendAll() {
    if (isSending) return;
    isSending = true;
    try {
      for (;;) {
        const batch = [...room.list()].slice(0, MOST_AT_ONCE);
        if (!batch.length) {
          if (!isBehind) break;
          // What is said while the answer is on its way isn't in it. Once that is sent, it's all read once more.
          isBehind = false;
          load(await read());
          if (room.list().size) isBehind = true;
          continue;
        }
        await send(
          me.learner,
          batch.flatMap(([, one]) => ('check' in one ? one.check : [])),
          batch.flatMap(([, one]) => ('takenBack' in one ? one.takenBack : [])),
        );
        const isMadeHere = (one: Waiting) => made.has('check' in one ? one.check.id : one.takenBack);
        if (!batch.every(([, one]) => isMadeHere(one))) isBehind = true;
        room.remove(batch.map(([name]) => name));
      }
      hasFailed = false;
    } catch (error) {
      hasFailed = true;
      isBehind = true;
      if (error instanceof PanelClosed) onClosed(error.why);
    } finally {
      isSending = false;
      refresh();
    }
  }

  load(saved);

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    /**
     * A new recording that sounds right is also the one that learners hear from then on.
     *
     * @param recording The one that they heard.
     * @returns The ids, for taking them back.
     */
    check(
      entry: Entry,
      verdicts: Partial<Record<Subject, Verdict>>,
      recording = snapshot.heardIn(entry),
    ): string[] {
      const at = new Date().toISOString();
      const ids: string[] = [];
      for (const subject of ['text', 'sound'] as const) {
        const verdict = verdicts[subject];
        const hash = subject === 'text' ? entry.textHash : recording?.hash;
        if (!verdict || !hash || !entry.about.includes(subject)) continue;
        const isChosen = subject === 'sound' && verdict.isRight && hash !== entry.recording?.hash;
        const check = {
          ...{ id: crypto.randomUUID(), lineId: entry.lineId, subject, hash, at },
          ...verdict,
          ...(isChosen && { chosenFor: entry.lt, inTalksBy: entry.inTalksBy }),
        };
        room.add({ check });
        made.set(check.id, asSaved(check));
        see(asSaved(check));
        ids.push(check.id);
      }
      refresh();
      void sendAll();
      return ids;
    },
    takeBack(ids: string[]) {
      for (const id of ids) {
        room.add({ takenBack: id });
        takenBack.add(id);
      }
      refresh();
      void sendAll();
    },
    send: sendAll,
    /** Reads everything again, once what was said has been sent. */
    readAgain() {
      isBehind = true;
      void sendAll();
    },
    load,
  };
}

export type Checkbook = ReturnType<typeof createCheckbook>;
