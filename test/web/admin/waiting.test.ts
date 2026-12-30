import { expect, test, vi } from 'vitest';
import { createWaitingRoom, type Waiting } from '@/admin/waiting';
import type { NewCheck } from '@/api/admin';

const check = (id: string): Waiting => ({
  check: { id, lineId: 'raides-w1', subject: 'text', hash: 'a', isRight: true } as NewCheck,
  at: '2026-12-31T00:00:00Z',
});

test('a check waits through a reload, in the order in which it was made', () => {
  const storage = localStorage;
  storage.clear();
  const room = createWaitingRoom(storage, 'ona', () => 5);
  room.add(check('b'));
  room.add(check('a'));
  room.add({ takenBack: 'b' });

  const after = [...createWaitingRoom(storage, 'ona').list().values()];

  expect(after).toEqual([check('b'), check('a'), { takenBack: 'b' }]);
});

test('nobody sees the checks of someone else, and only what was sent is removed', () => {
  localStorage.clear();
  const ona = createWaitingRoom(localStorage, 'ona');
  ona.add(check('a'));
  const [first] = ona.list().keys();
  // Another tab adds one while the first is on its way.
  createWaitingRoom(localStorage, 'ona', () => Date.now() + 1000).add(check('b'));
  ona.remove([first ?? '']);

  expect([...ona.list().values()]).toEqual([check('b')]);
  expect(createWaitingRoom(localStorage, 'jonas').list().size).toBe(0);
});

test('a full or missing storage loses nothing while the page is open', () => {
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError');
  });
  localStorage.clear();
  for (const storage of [localStorage, null]) {
    const room = createWaitingRoom(storage, 'ona');
    room.add(check('a'));
    expect([...room.list().values()]).toEqual([check('a')]);
    room.remove(room.list().keys());
    expect(room.list().size).toBe(0);
  }
  full.mockRestore();
});

test('something unreadable in storage is thrown away', () => {
  localStorage.clear();
  localStorage.setItem('gandrius-check-ona-000000000000001-a', '{"che');
  expect(createWaitingRoom(localStorage, 'ona').list().size).toBe(0);
  expect(localStorage).toHaveLength(0);
});
