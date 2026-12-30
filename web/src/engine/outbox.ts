import type { components } from '@/api/schema';

/** Something the learner did, as it is sent to the server. */
export type ProgressEvent = components['schemas']['SentEvent'];

export type Outbox = {
  /**
   * @param order A number that goes up with each event, also when the clock is set back and their times don't.
   * @param by The learner whose progress was on the screen. Null for a guest that the server doesn't know yet.
   * @returns False when it didn't fit in storage, and only lasts until the page is closed.
   */
  add(event: ProgressEvent, order: number, by: string | null): boolean;
  /** The first events first, by the names that `remove` takes. As many as fit in `maxBytes` of JSON, but at least one. */
  oldest(max: number, maxBytes?: number, isWanted?: Which): Map<string, ProgressEvent>;
  remove(names: Iterable<string>): void;
  /**
   * Removes the events with this order and the ones before it, once the server has the progress they led to. Answers of
   * the placement test stay, because they aren't part of the progress.
   */
  removeUpTo(order: number): void;
  isEmpty(): boolean;
  /** Whether something didn't fit in storage, and is lost when the page is closed. */
  isAnythingUnsaved(): boolean;
  some(isWanted: Which): boolean;
  clear(): void;
  /** Puts each event in the outbox that `place` says, which can be this one, and forgets it when there is none. */
  sort(place: (event: ProgressEvent, by: string | null) => Outbox | null): void;
};

type Which = (event: ProgressEvent, by: string | null) => boolean;

/** By is missing in what was saved before there were accounts. */
type Saved = ProgressEvent & { by?: string | null };

const PREFIX = 'gandrius-event-';
/** For events that wait for an answer from the learner. They don't start with the other prefix. */
export const ASIDE = 'gandrius-aside-';
const ORDER_LENGTH = 15;

/** Events that the server doesn't have yet. Each has its own place in storage, so tabs can't overwrite each other's. */
export function createOutbox(storage: Storage, prefix = PREFIX): Outbox {
  /** What didn't fit in storage. It lasts until the page is closed, like the progress itself. */
  const unsaved = new Map<string, Saved>();

  /** The order comes first in a name, so sorting by name puts them in order. */
  const nameOf = (order: number, id: string) => `${prefix}${String(order).padStart(ORDER_LENGTH, '0')}-${id}`;
  const names = () =>
    [...Object.keys(storage).filter((name) => name.startsWith(prefix)), ...unsaved.keys()].sort();

  function read(name: string): Saved | null {
    const event = unsaved.get(name);
    if (event) return event;
    try {
      return JSON.parse(storage.getItem(name) ?? 'null');
    } catch {
      return null;
    }
  }

  function remove(these: Iterable<string>) {
    for (const name of these) {
      unsaved.delete(name);
      storage.removeItem(name);
    }
  }

  function add(event: ProgressEvent, order: number, by: string | null) {
    const name = nameOf(order, event.id);
    // Without a name for nobody, so that one from before there were accounts doesn't grow when it moves to a full storage.
    const saved = by === null ? event : { ...event, by };
    try {
      storage.setItem(name, JSON.stringify(saved));
      unsaved.delete(name);
      return true;
    } catch {
      unsaved.set(name, saved);
      return false;
    }
  }

  const outbox: Outbox = {
    add,
    oldest(max, maxBytes = Number.POSITIVE_INFINITY, isWanted = () => true) {
      const found = new Map<string, ProgressEvent>();
      let bytes = 0;
      for (const name of names()) {
        if (found.size === max) break;
        const saved = read(name);
        if (!saved) {
          remove([name]);
          continue;
        }
        const { by = null, ...event } = saved;
        if (!isWanted(event, by)) continue;
        bytes += new TextEncoder().encode(`${JSON.stringify(event)},`).length;
        if (found.size && bytes > maxBytes) break;
        found.set(name, event);
      }
      return found;
    },
    remove,
    removeUpTo: (order) =>
      remove(names().filter((name) => name < nameOf(order + 1, '') && read(name)?.kind !== 'placement')),
    isEmpty: () => names().length === 0,
    isAnythingUnsaved: () => unsaved.size > 0,
    some: (isWanted) =>
      names().some((name) => {
        const { by = null, ...event } = read(name) ?? {};
        return 'id' in event && isWanted(event, by);
      }),
    clear: () => remove(names()),
    sort(place) {
      for (const name of names()) {
        const saved = read(name);
        if (!saved) continue;
        const { by = null, ...event } = saved;
        const to = place(event, by);
        if (to === outbox) continue;
        const move = () =>
          to?.add(event, Number(name.slice(prefix.length, prefix.length + ORDER_LENGTH)), by);
        // Added there first, so that it isn't lost when the page is closed in between. Storage can be too full for both.
        const isSaved = move();
        remove([name]);
        if (isSaved === false) move();
      }
    },
  };
  return outbox;
}
