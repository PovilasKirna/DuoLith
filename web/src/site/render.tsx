import { renderToString } from 'react-dom/server';
import { LinesProvider, type Sound } from '@/app/services';
import { siteCourse } from './lines';
import { pages } from './pages';

/* Only for the build. */

// Nobody can press a button yet.
const noSound = {} as Sound;

export const finished = pages.map(({ Page, ...about }) => ({
  ...about,
  html: renderToString(
    <LinesProvider course={siteCourse} sound={noSound}>
      <Page />
    </LinesProvider>,
  ),
}));
