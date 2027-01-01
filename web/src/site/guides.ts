type Guide = {
  path: string;
  name: string;
  about: string;
  /** What stands on its tile. */
  tile: string;
  /** The level whose colour it has. */
  level: number;
};

/** To look things up without a lesson. `pages.ts` has what's on each page. */
export const guides = [
  {
    path: '/guides/cases',
    name: 'The seven cases',
    about: 'What each one does, with a table',
    tile: '-ą',
    level: 1,
  },
  {
    path: '/guides/numbers',
    name: 'Numbers',
    about: 'One to a hundred, and what comes after them',
    tile: '21',
    level: 5,
  },
  {
    path: '/guides/alphabet',
    name: 'The alphabet',
    about: '32 letters, nine of them new to you',
    tile: 'Žž',
    level: 2,
  },
  {
    path: '/guides/greetings',
    name: 'Greetings',
    about: 'Hello, thank you and goodbye',
    tile: 'Labas',
    level: 3,
  },
  {
    path: '/guides/stress',
    name: 'Stress',
    about: 'Which part of a word is louder',
    tile: 'à',
    level: 4,
  },
] satisfies Guide[];
