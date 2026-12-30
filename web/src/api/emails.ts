import { inTurn } from '@/engine/progress-sync';
import { api, timeout } from './client';

/** Also works in a browser that can't keep any progress, and so has no turns. */
export async function switchEmailOff(key: string, kind: string) {
  const send = () =>
    api.POST('/api/emails/off/{key}/{kind}', { params: { path: { key, kind } }, signal: timeout() });
  const { response } = await (navigator.locks ? inTurn(send) : send());
  if (!response.ok) throw new Error(`Switching an email off: ${response.status}`);
}
