import type { NewCheck } from '@/api/admin';

/** Something that the server doesn't know yet. */
export type Waiting = { check: NewCheck; at: string } | { takenBack: string };

const ORDER_LENGTH = 15;

/**
 * Checks that wait for a connection, or for signing in again. They belong to one account, so nobody sends those of someone
 * else. Each has its own place in storage, so tabs can't overwrite each other's.
 */
export function createWaitingRoom(storage: Storage | null, learner: string, clock = Date.now) {
  const prefix = `gandrius-check-${learner}-`;
  /** What didn't fit in storage. It lasts until the page is closed. */
  const unsaved = new Map<string, Waiting>();
  let last = 0;

  const names = () =>
    [...Object.keys(storage ?? {}).filter((name) => name.startsWith(prefix)), ...unsaved.keys()].sort();

  function read(name: string): Waiting | null {
    try {
      return unsaved.get(name) ?? JSON.parse(storage?.getItem(name) ?? 'null');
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
    add(one: Waiting) {
      // The time says which came first, also in another tab. Two in the same moment still need an order.
      last = Math.max(last + 1, clock());
      const id = 'check' in one ? one.check.id : one.takenBack;
      const name = `${prefix}${String(last).padStart(ORDER_LENGTH, '0')}-${id}`;
      try {
        if (!storage) throw new Error('No storage');
        storage.setItem(name, JSON.stringify(one));
      } catch {
        unsaved.set(name, one);
      }
    },
    /** The first ones first, by the names that `remove` takes. */
    list(): Map<string, Waiting> {
      const found = new Map<string, Waiting>();
      for (const name of names()) {
        const one = read(name);
        if (one) found.set(name, one);
        else remove([name]);
      }
      return found;
    },
    remove,
  };
}

export type WaitingRoom = ReturnType<typeof createWaitingRoom>;
