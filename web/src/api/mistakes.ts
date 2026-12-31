import type { ItemId } from '@/types';
import { api, timeout } from './client';

/** @param courseVersion The version on the screen, which says what lines a word is in. */
export const mistakesOn = (courseVersion: number) => async (wordId: ItemId) => {
  const { data, response } = await api.GET('/api/progress/mistakes/{wordId}', {
    params: { path: { wordId }, query: { courseVersion } },
    signal: timeout(),
  });
  // Someone new has none, and neither has a word that isn't in the course.
  if (response.status === 401 || response.status === 404) return [];
  if (!data) throw new Error(`Finding mistakes: ${response.status}`);
  return data.mistakes;
};
