import type { MistakesAbout } from '@/app/services';
import { api, timeout } from './client';

/** @param courseVersion The version on the screen, which says what lines a word or a form is in. */
export const mistakesOn = (courseVersion: number) => async (about: MistakesAbout) => {
  const query = { courseVersion };
  const { data, response } = await ('form' in about
    ? api.GET('/api/progress/mistakes/forms/{form}', { params: { path: about, query }, signal: timeout() })
    : api.GET('/api/progress/mistakes/{wordId}', { params: { path: about, query }, signal: timeout() }));
  // Someone new has none, and neither has a word that isn't in the course.
  if (response.status === 401 || response.status === 404) return [];
  if (!data) throw new Error(`Finding mistakes: ${response.status}`);
  return data.mistakes;
};
