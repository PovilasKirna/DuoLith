import { type ComponentType, createElement } from 'react';
import { FrontPage } from './FrontPage';
import { GuidesPage } from './GuidesPage';
import { pageCount, pathOf } from './guideList';
import { guides } from './guides';
import { AlphabetGuide } from './guides/AlphabetGuide';
import { CasesGuide } from './guides/CasesGuide';
import { GreetingsGuide } from './guides/GreetingsGuide';
import { NumbersGuide } from './guides/NumbersGuide';
import { StressGuide } from './guides/StressGuide';

type SitePage = {
  path: string;
  title: string;
  /** What a search shows below the title. */
  description: string;
  Page: ComponentType;
};

const guideLists = Array.from({ length: pageCount(guides) }, (_, n): SitePage => {
  const page = n + 1;
  return {
    path: pathOf(page),
    title: `Guides to Lithuanian${page > 1 ? `, page ${page}` : ''} | Gandrius`,
    description:
      'Free guides to Lithuanian: cases, numbers, the alphabet, greetings and more. Search them, and hear how each line sounds.',
    Page: () => createElement(GuidesPage, { page }),
  };
});

/** The pages that the build writes as finished HTML, so that a search finds them. */
export const pages: SitePage[] = [
  {
    path: '/',
    title: 'Learn Lithuanian with Gandrius',
    description:
      'Learn Lithuanian in short, free lessons, with every ending explained. No account needed, on a phone or a computer.',
    Page: FrontPage,
  },
  ...guideLists,
  {
    path: '/guides/cases',
    title: 'The seven Lithuanian cases | Gandrius',
    description:
      'What each of the seven Lithuanian cases does, with a table of endings and a sentence to listen to for each one.',
    Page: CasesGuide,
  },
  {
    path: '/guides/numbers',
    title: 'Lithuanian numbers | Gandrius',
    description:
      'Lithuanian numbers from one to a hundred in tables, and which ending comes after each of them, with euros to count.',
    Page: NumbersGuide,
  },
  {
    path: '/guides/alphabet',
    title: 'The Lithuanian alphabet | Gandrius',
    description:
      'All 32 letters of the Lithuanian alphabet, how the nine new ones sound, and a word to listen to for each of them.',
    Page: AlphabetGuide,
  },
  {
    path: '/guides/greetings',
    title: 'Lithuanian greetings | Gandrius',
    description:
      'How to say hello, how are you, thank you, please and goodbye in Lithuanian, who to say it to, and how it sounds.',
    Page: GreetingsGuide,
  },
  {
    path: '/guides/stress',
    title: 'Lithuanian stress | Gandrius',
    description:
      'Which part of a Lithuanian word is louder, how it moves when the ending changes, and what the accent marks in a dictionary mean.',
    Page: StressGuide,
  },
];

export const findPage = (path: string) => pages.find((page) => page.path === path);
