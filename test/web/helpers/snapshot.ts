import type { Snapshot } from '@/engine/progress-sent';

/** What the server has of a learner who hasn't done anything yet. */
export const snapshotOf = (learner: string): Snapshot => ({
  learner,
  revision: 1,
  hearts: 5,
  nextHeartAt: null,
  lessonsDone: {},
  partsDone: {},
  goldAt: {},
  xpByDay: {},
  items: {},
  settings: { dailyGoal: 20, soundEffects: true, haptics: true, start: null },
});
