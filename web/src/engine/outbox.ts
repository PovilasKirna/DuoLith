import type { components } from '@/api/schema';

/** Something the learner did, as it is sent to the server. */
export type ProgressEvent = components['schemas']['SentEvent'];

export type Outbox = {
  /** @param order A number that goes up with each event, also when the clock is set back and their times don't. */
  add(event: ProgressEvent, order: number): void;
  /** The first events first, by the names that `remove` takes. As many as fit in `maxBytes` of JSON, but at least one. */
  oldest(max: number, maxBytes?: number): Map<string, ProgressEvent>;
  remove(names: Iterable<string>): void;
  /**
   * Removes the events with this order and the ones before it, once the server has the progress they led to. Answers of
   * the placement test stay, because they aren't part of the progress.
   */
  removeUpTo(order: number): void;
  isEmpty(): boolean;
  clear(): void;
  /** Puts all events that `isWanted` accepts in another outbox, and forgets the others. */
  moveTo(other: Outbox, isWanted?: (event: ProgressEvent) => boolean): void;
};

const PREFIX = 'gandrius-event-';
/** For events that wait for an answer from the learner. They don't start with the other prefix. */
export const ASIDE = 'gandrius-aside-';
const ORDER_LENGTH = 15;

/** Events that the server doesn't have yet. Each has its own place in storage, so tabs can't overwrite each other's. */
export function createOutbox(storage: Storage, prefix = PREFIX): Outbox {
  /** What didn't fit in storage. It lasts until the page is closed, like the progress itself. */
  const unsaved = new Map<string, ProgressEvent>();

  /** The order comes first in a name, so sorting by name puts them in order. */
  const nameOf = (order: number, id: string) => `${prefix}${String(order).padStart(ORDER_LENGTH, '0')}-${id}`;
  const names = () =>
    [...Object.keys(storage).filter((name) => name.startsWith(prefix)), ...unsaved.keys()].sort();

  function read(name: string): ProgressEvent | null {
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

  function add(event: ProgressEvent, order: number) {
    const name = nameOf(order, event.id);
    try {
      storage.setItem(name, JSON.stringify(event));
    } catch {
      unsaved.set(name, event);
    }
  }

  return {
    add,
    oldest(max, maxBytes = Number.POSITIVE_INFINITY) {
      const found = new Map<string, ProgressEvent>();
      let bytes = 0;
      for (const name of names()) {
        if (found.size === max) break;
        const event = read(name);
        if (!event) {
          remove([name]);
          continue;
        }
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
    clear: () => remove(names()),
    moveTo(other, isWanted = () => true) {
      for (const name of names()) {
        const event = read(name);
        remove([name]);
        if (event && isWanted(event))
          other.add(event, Number(name.slice(prefix.length, prefix.length + ORDER_LENGTH)));
      }
    },
  };
}
