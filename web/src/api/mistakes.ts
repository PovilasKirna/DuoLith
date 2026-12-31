import type { ItemId } from '@/types';
import { api, timeout } from './client';

export async function findMistakes(wordId: ItemId) {
  const params = { path: { wordId } };
  const { data, response } = await api.GET('/api/progress/mistakes/{wordId}', { params, signal: timeout() });
  // Someone new has none, and neither has a word that isn't in the course any more.
  if (response.status === 401 || response.status === 404) return [];
  if (!data) throw new Error(`Finding mistakes: ${response.status}`);
  return data.mistakes;
}
