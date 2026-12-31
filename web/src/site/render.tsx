import { renderToString } from 'react-dom/server';
import { LinesProvider, type Sound } from '@/app/services';
import { normalise, plain } from '@/engine/text';
import { siteCourse, siteRecordings } from './lines';
import { pages } from './pages';

/* Only for the build. */

export { filesForSearch, SITE } from './forSearch';

// Nobody can press a button yet, but the page has to know which lines get one.
const noSound: Pick<Sound, 'canHear'> = {
  canHear: (id) => siteRecordings.has(normalise(plain(siteCourse.item(id).lt))),
};

export const finished = pages.map(({ Page, ...about }) => ({
  ...about,
  html: renderToString(
    <LinesProvider course={siteCourse} sound={noSound as Sound}>
      <Page />
    </LinesProvider>,
  ),
}));
