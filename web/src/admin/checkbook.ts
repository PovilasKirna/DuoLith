import {
  type AdminLine,
  type Me,
  type NewCheck,
  PanelClosed,
  type SavedCheck,
  type WhyClosed,
} from '@/api/admin';
import type { Waiting, WaitingRoom } from './waiting';

export type Subject = SavedCheck['subject'];
export type LineState = {
  /** What counts for the text and for the sound. Nothing when nobody has checked it, or when it has changed since. */
  text?: SavedCheck;
  sound?: SavedCheck;
  isWrong: boolean;
  /** Still to be checked. A wrong one isn't: it has to be corrected first, and then it's new. */
  isLeft: boolean;
};

export type Snapshot = {
  stateOf(line: AdminLine): LineState;
  /** What counts for a recording, also for one that no line plays. */
  soundOf(hash: string): SavedCheck | undefined;
  /** The line that this person checked last, also on another device. */
  lastLineId: string | null;
  /** How many the server doesn't have yet, after trying. */
  waiting: number;
};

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

const hashOf = (line: AdminLine, subject: Subject) =>
  subject === 'text' ? line.textHash : line.recording?.hash;
/** Lines with the same words share a recording, and then one check is enough for both. */
const keyOf = (subject: Subject, hash: string, lineId: string) =>
  subject === 'sound' ? `sound ${hash}` : `text ${hash} ${lineId}`;

/** What everyone has said about the lines. A check counts here at once, and is sent when there's a connection. */
export function createCheckbook({ me, saved, room, send, read, onClosed }: Options) {
  const listeners = new Set<() => void>();
  /** The newest first. */
  let checks: SavedCheck[] = [];
  /** Those that were made on this page, since it was opened. */
  const made = new Map<string, SavedCheck>();
  const takenBack = new Set<string>();
  /** Something was sent that was made in another tab, or before a reload. Then only the server knows what counts now. */
  let isBehind = false;
  let isSending = false;
  let hasFailed = false;
  let snapshot: Snapshot;

  const asSaved = (check: NewCheck): SavedCheck => ({
    ...check,
    note: check.note ?? null,
    by: me.name,
    isMine: true,
  });

  /** As on the server, the time says which one counts. Of two at the same time, that's the one that came last. */
  function see(...some: SavedCheck[]) {
    const ids = new Set(some.map(({ id }) => id));
    const others = checks.filter(({ id }) => !ids.has(id));
    checks = [...some, ...others].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }

  /** What the server has, with what it may not have yet: what waits, and what was made here while it answered. */
  function load(all: SavedCheck[]) {
    checks = all;
    const waiting: SavedCheck[] = [];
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
    const find = (line: AdminLine, subject: Subject) => {
      const hash = hashOf(line, subject);
      return hash ? counting.get(keyOf(subject, hash, line.id)) : undefined;
    };
    snapshot = {
      stateOf(line) {
        const [text, sound] = [find(line, 'text'), find(line, 'sound')];
        const isWrong = text?.isRight === false || sound?.isRight === false;
        return { text, sound, isWrong, isLeft: !isWrong && (!text || (!!line.recording && !sound)) };
      },
      soundOf: (hash) => counting.get(keyOf('sound', hash, '')),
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
        if (!batch.length) break;
        await send(
          me.learner,
          batch.flatMap(([, one]) => ('check' in one ? one.check : [])),
          batch.flatMap(([, one]) => ('takenBack' in one ? one.takenBack : [])),
        );
        const isMadeHere = (one: Waiting) => made.has('check' in one ? one.check.id : one.takenBack);
        if (!batch.every(([, one]) => isMadeHere(one))) isBehind = true;
        room.remove(batch.map(([name]) => name));
      }
      if (isBehind) {
        load(await read());
        isBehind = false;
      }
      hasFailed = false;
    } catch (error) {
      hasFailed = true;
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
    /** @returns The ids, for taking them back. */
    check(line: AdminLine, verdicts: Partial<Record<Subject, Verdict>>): string[] {
      const at = new Date().toISOString();
      const ids: string[] = [];
      for (const subject of ['text', 'sound'] as const) {
        const [verdict, hash] = [verdicts[subject], hashOf(line, subject)];
        if (!verdict || !hash) continue;
        const check = { id: crypto.randomUUID(), lineId: line.id, subject, hash, at, ...verdict };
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
    load,
  };
}

export type Checkbook = ReturnType<typeof createCheckbook>;
