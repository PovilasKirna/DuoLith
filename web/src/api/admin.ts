import { api, type Schema, timeout } from './client';

export type Me = Schema<'MemberResponse'>;
export type Right = Schema<'Right'>;
export type AdminLine = Schema<'AdminLine'>;
export type AdminTopic = Schema<'AdminTopic'>;
export type SavedCheck = Schema<'CheckResponse'>;
export type NewCheck = Schema<'CheckRequest'>;

/** `no-role` is also for when another tab has signed in someone else. Then it's no longer the panel of whoever opened it. */
export type WhyClosed = 'no-role' | 'sign-in';

/** The server doesn't let them into the panel, or no longer. */
export class PanelClosed extends Error {
  readonly why: WhyClosed;
  constructor(why: WhyClosed) {
    super(`The panel is closed: ${why}`);
    this.why = why;
  }
}

async function ask<T>(request: Promise<{ data?: T; response: Response }>): Promise<T> {
  const { data, response } = await request;
  if (response.ok) return data as T;
  if (response.status === 403) throw new PanelClosed('sign-in');
  if (response.status === 404 || response.status === 409) throw new PanelClosed('no-role');
  throw new Error(`The panel asked ${response.url}: ${response.status}`);
}

export const readMe = () => ask(api.GET('/api/admin/me', { signal: timeout() }));
export const readLines = () => ask(api.GET('/api/admin/lines', { signal: timeout() }));
export const readChecks = () => ask(api.GET('/api/admin/checks', { signal: timeout() }));

/** @param by Whose they are, which has to be whoever is signed in. */
export const saveChecks = (by: string, checks: NewCheck[], takenBack: string[]) =>
  ask(api.POST('/api/admin/checks', { body: { by, checks, takenBack }, signal: timeout() }));
