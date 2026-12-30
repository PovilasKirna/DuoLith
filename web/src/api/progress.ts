import type { ProgressServer } from '@/engine/progress-sync';
import { api } from './client';

/** Long enough for a server that has to start first. */
const limit = () => AbortSignal.timeout(30_000);

function failed(what: string, status: number) {
  return new Error(`${what}: ${status}`);
}

/** The learner's progress on the server. The browser sends a cookie along, which this code can't see. */
export const progressServer: ProgressServer = {
  async read() {
    const { data, response } = await api.GET('/api/progress', { signal: limit() });
    if (response.status === 204) return null;
    if (!data) throw failed('Reading the progress', response.status);
    return data;
  },
  async identify(guestKey) {
    const { data, response } = await api.POST('/api/progress/events', {
      body: { events: [], guestKey },
      signal: limit(),
    });
    if (data) return data;
    if (response.status === 401) return 'ended';
    if (response.status === 409) return 'someone-else';
    if (response.status === 410) return 'gone';
    throw failed('Identifying the guest', response.status);
  },
  async send(events, learner) {
    const { data, response } = await api.POST('/api/progress/events', {
      body: { events, learner },
      // The request goes on when the page is closed.
      keepalive: true,
      signal: limit(),
    });
    if (data) return data;
    if (response.status === 400) return 'refused';
    throw failed('Sending events', response.status);
  },
  async import(sent) {
    const { data, response } = await api.POST('/api/progress/import', { body: sent, signal: limit() });
    if (data) return data;
    if (response.status === 409) return 'refused';
    throw failed('Importing progress', response.status);
  },
  async join(guestKey, learner, more) {
    const { data, response } = await api.POST('/api/account/guest', {
      body: { guestKey, learner, ...more },
      signal: limit(),
    });
    if (data) return data.outcome;
    throw failed('Joining the guest', response.status);
  },
  async signOut(learner) {
    const { response } = await api.POST('/api/account/sign-out', {
      params: { query: { learner } },
      signal: limit(),
    });
    if (response.ok) return 'done';
    if (response.status === 409) return 'gone';
    throw failed('Signing out', response.status);
  },
  async deleteAccount(learner) {
    const { response } = await api.DELETE('/api/account', {
      params: { query: { learner } },
      signal: limit(),
    });
    if (response.ok) return 'done';
    if (response.status === 401 || response.status === 409) return 'gone';
    if (response.status === 403) return 'sign-in-again';
    if (response.status === 422) return 'last-admin';
    throw failed('Deleting the account', response.status);
  },
};
