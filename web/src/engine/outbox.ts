import type { components } from '@/api/schema';

/** Something the learner did, as it is sent to the server. */
export type ProgressEvent = components['schemas']['SentEvent'];

export type Outbox = {
  /** @param order A number that goes up with each event, also when the clock is set back and their times don't. */
  add(event: ProgressEvent, order: number): void;
  /** The first events first, by the names that `remove` takes. */
  oldest(max: number): Map<string, ProgressEvent>;
  remove(names: Iterable<string>): void;
  /** Removes the events with this order and the ones before it. */
  removeUpTo(order: number): void;
  isEmpty(): boolean;
};

const PREFIX = 'gandrius-event-';
const ORDER_LENGTH = 15;

/** Events that the server doesn't have yet. Each has its own place in storage, so tabs can't overwrite each other's. */
export function createOutbox(storage: Storage | null): Outbox {
  /** What didn't fit in storage. It lasts until the page is closed, like the progress itself. */
  const unsaved = new Map<string, ProgressEvent>();

  /** The order comes first in a name, so sorting by name puts them in order. */
  const nameOf = (order: number, id: string) => `${PREFIX}${String(order).padStart(ORDER_LENGTH, '0')}-${id}`;
  const names = () =>
    [...Object.keys(storage ?? {}).filter((name) => name.startsWith(PREFIX)), ...unsaved.keys()].sort();

  function read(name: string): ProgressEvent | null {
    const event = unsaved.get(name);
    if (event) return event;
    try {
      return JSON.parse(storage?.getItem(name) ?? 'null');
    } catch {
      return null;
    }
  }

  function remove(these: Iterable<string>) {
    for (const name of these) {
      unsaved.delete(name);
      storage?.removeItem(name);
    }
  }

  return {
    add(event, order) {
      const name = nameOf(order, event.id);
      try {
        if (!storage) throw new Error('No storage');
        storage.setItem(name, JSON.stringify(event));
      } catch {
        unsaved.set(name, event);
      }
    },
    oldest(max) {
      const found = new Map<string, ProgressEvent>();
      for (const name of names()) {
        if (found.size === max) break;
        const event = read(name);
        if (event) found.set(name, event);
        else remove([name]);
      }
      return found;
    },
    remove,
    removeUpTo: (order) => remove(names().filter((name) => name < nameOf(order + 1, ''))),
    isEmpty: () => names().length === 0,
  };
}
