import type { ComponentType } from 'react';
import { FrontPage } from './FrontPage';

type SitePage = {
  path: string;
  title: string;
  /** What a search shows below the title. */
  description: string;
  Page: ComponentType;
};

/** The pages that the build writes as finished HTML, so that a search finds them. */
export const pages: SitePage[] = [
  {
    path: '/',
    title: 'Learn Lithuanian with Gandrius',
    description:
      'Learn Lithuanian in short, free lessons, with every ending explained. No account needed, on a phone or a computer.',
    Page: FrontPage,
  },
];

export const findPage = (path: string) => pages.find((page) => page.path === path);
