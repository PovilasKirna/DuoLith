export type Guide = {
  path: string;
  name: string;
  /** One short line, for its card under other pages. */
  about: string;
  /** A sentence, for the page with all guides. */
  summary: string;
  topic: 'Grammar' | 'Sounds' | 'Words' | 'Everyday';
  /** The day it was written. */
  added: string;
  /** What stands on its tile. */
  tile: string;
  /** The words on its cover. The last one stands out. */
  cover: string[];
  /** The level whose colour it has. */
  level: number;
  /** What else people may search for. */
  alsoFoundBy: string;
};

/**
 * To look things up without a lesson. `pages.ts` has what's on each page. The first ones are for beginners, because other
 * pages only show those.
 */
export const guides: Guide[] = [
  {
    path: '/guides/cases',
    name: 'The seven cases',
    about: 'What each one does, with a table',
    summary: 'What each one does, with a table of endings and a sentence to listen to.',
    topic: 'Grammar',
    added: '2026-12-31',
    tile: '-ą',
    cover: ['-as', '-o', '-ą'],
    level: 1,
    alsoFoundBy:
      'nouns declension nominative genitive dative accusative instrumental locative vocative linksniai',
  },
  {
    path: '/guides/numbers',
    name: 'Numbers',
    about: 'One to a hundred, and what comes after them',
    summary: 'One to a hundred, and which ending comes after each of them.',
    topic: 'Words',
    added: '2026-12-31',
    tile: '21',
    cover: ['1', '10', '21'],
    level: 5,
    alsoFoundBy: 'count money euros euras eurai eurų vienas du trys dešimt šimtas skaičiai',
  },
  {
    path: '/guides/alphabet',
    name: 'The alphabet',
    about: '32 letters, nine of them new to you',
    summary: '32 letters, nine of them new to you, and how they sound.',
    topic: 'Sounds',
    added: '2026-12-31',
    tile: 'Žž',
    cover: ['Ą', 'Č', 'Ž'],
    level: 2,
    alsoFoundBy: 'abc pronunciation vowels ą č ę ė į š ų ū ž raidės abėcėlė',
  },
  {
    path: '/guides/greetings',
    name: 'Greetings',
    about: 'Hello, thank you and goodbye',
    summary: 'Hello, how are you, thank you and goodbye, and who to say it to.',
    topic: 'Everyday',
    added: '2026-12-31',
    tile: 'Labas',
    cover: ['Labas!'],
    level: 3,
    alsoFoundBy: 'hi bye please polite morning evening labas ačiū prašau sveiki viso gero',
  },
  {
    path: '/guides/stress',
    name: 'Stress',
    about: 'Which part of a word is louder',
    summary: 'Which part of a word is louder, and how it moves when the ending changes.',
    topic: 'Sounds',
    added: '2027-01-01',
    tile: 'à',
    cover: ['mo', 'kyk', 'la'],
    level: 4,
    alsoFoundBy: 'accent marks pronunciation syllables dictionary kirtis',
  },
];
