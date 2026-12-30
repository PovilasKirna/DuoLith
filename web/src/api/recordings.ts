import type { Recordings } from '@/audio/sound';
import { api } from './client';

const LONGEST_WAIT_MS = 10_000;

/** What each text plays. Without the list the lessons still work, only silently, so a problem gives an empty one. */
export async function loadRecordings(): Promise<Recordings> {
  try {
    const { data = [] } = await api.GET('/api/recordings', { signal: AbortSignal.timeout(LONGEST_WAIT_MS) });
    return new Map(data.map((recording) => [recording.text, recording]));
  } catch {
    return new Map();
  }
}
