import { atTheCafe } from '@test/helpers/engine';
import type { Entry } from '@/admin/entries';
import type {
  AdminLine,
  AdminTopic,
  Answers,
  CourseChanges,
  Recording,
  SavedCheck,
  Voice,
} from '@/api/admin';

/* A few lines as the server gives them, for the tests of the admin panel. */

export const ONA = '01a2c310-fc40-7a0b-a501-315501960732';

export const line = (id: string, lt: string, en: string, topicId = 'gimtadienis', sound = id): Entry => ({
  id,
  lineId: id,
  about: 'text and sound',
  inTalksBy: null,
  topicId,
  version: 1,
  kind: 'phrase',
  lt,
  en,
  textHash: `text-${id}`,
  newRecordings: 0,
  newest: null,
  talk: null,
  change: 'none',
  problems: [],
  isHeld: false,
  isOut: false,
  recording: { text: lt, hash: `sound-${sound}`, voice: 'alice', way: 'alone', says: null, meaning: null },
});

export const silent = <One extends AdminLine>(one: One): One => ({ ...one, recording: null });

/** With a recording that nobody has listened to yet. */
export const withNew = <One extends AdminLine>(one: One, hash = `new-${one.id}`): One => ({
  ...one,
  newRecordings: 1,
  newest: { text: one.lt, hash, voice: 'rima', way: 'alone', says: null, meaning: null },
});

const recordingOf = (text: string, hash: string, voice: Voice): Recording => ({
  ...{ text, hash, voice, way: 'alone' },
});

/** A talk whose first line has no sound yet. */
export const talk: AdminLine = {
  ...silent(line('kavineje', atTheCafe.lt, atTheCafe.en)),
  kind: 'talk',
  talk: {
    turns: atTheCafe.turns.map((turn, at) => {
      const voice = at % 2 ? 'rima' : 'zilvinas';
      const recording = at ? recordingOf(turn.lt, `talk-${at + 1}`, voice) : null;
      return { ...turn, voice, recording, newRecordings: 0, newest: null };
    }),
    questions: atTheCafe.questions,
  },
};

export const topic = (id: string, name: string, translation: string, level = 1): AdminTopic => ({
  ...{ id, name, translation, level },
  ...{ grammar: '', lessons: [], practice: [], state: 'live' as const, problems: [] },
});

export const topics: AdminTopic[] = [
  topic('raides', 'Raidės', 'Letters'),
  topic('gimtadienis', 'Mano gimtadienis', 'My birthday'),
  topic('orai', 'Orai', 'The weather', 2),
];

export const saved = (
  id: string,
  lineId: string,
  subject: 'text' | 'sound',
  change: Partial<SavedCheck> = {},
) => ({
  id,
  lineId,
  subject,
  hash: `${subject}-${lineId}`,
  isRight: true,
  note: null,
  by: 'Jonas',
  isMine: false,
  at: '2026-12-30T10:00:00Z',
  ...change,
});

/** The menu of the panel asks for these on each page. */
export const noAnswers: Answers = { toDecide: [], decided: [], editing: 'on' };
export const noChanges: CourseChanges = {
  live: { number: 14, since: '2025-12-28T10:00:00Z' },
  ...{ seen: 'seen-1', isSame: true, lines: [], topics: [], newWords: [], problems: [], editing: 'on' },
};
