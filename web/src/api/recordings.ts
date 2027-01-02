import { type Recordings, spokenBy, type VoiceRecordings } from '@/audio/sound';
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

/** What the lines of talks play. Without them, talks are shown in writing. */
export async function loadVoiceRecordings(): Promise<VoiceRecordings> {
  try {
    const signal = AbortSignal.timeout(LONGEST_WAIT_MS);
    const { data = [] } = await api.GET('/api/recordings/talks', { signal });
    return new Map(data.map(({ voice, text, hash }) => [spokenBy(voice, text), hash]));
  } catch {
    return new Map();
  }
}
