import { api, type Schema, timeout } from './client';

export type Me = Schema<'MemberResponse'>;
export type Right = Schema<'Right'>;
export type AdminLine = Schema<'AdminLine'>;
export type AdminTopic = Schema<'AdminTopic'>;
export type SavedCheck = Schema<'CheckResponse'>;
export type NewCheck = Schema<'CheckRequest'>;
export type Recording = Schema<'Recording'>;
export type Voice = Schema<'Voice'>;
export type Way = Schema<'RecordingWay'>;
/** One of the recordings of a text, with whether learners hear it. */
export type RecordingOfText = Schema<'RecordingOfText'>;
export type RecordingOrder = Schema<'RecordingRequest'>;
export type RecordingMade = Schema<'RecordingMade'>;
export type RecordingProblem = Schema<'RecordingProblem'>;
export type CreditsUsed = Schema<'CreditsUsed'>;
export type Role = Schema<'Role'>;
export type People = Schema<'PeopleResponse'>;
export type PersonWithRole = Schema<'PersonResponse'>;
export type FoundPerson = Schema<'FoundPersonResponse'>;
export type RoleOutcome = Schema<'RoleOutcome'>;
export type HistoryEntry = Schema<'HistoryEntry'>;
export type FieldChange = Schema<'FieldChange'>;
export type HistoryPage = Schema<'HistoryPage'>;
export type HistoryPart = 'course' | 'releases' | 'people';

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

/** What was sent is wrong, so sending it again doesn't help. */
export class NotAccepted extends Error {}

async function ask<T>(request: Promise<{ data?: T; response: Response }>): Promise<T> {
  const { data, response } = await request;
  if (response.ok) return data as T;
  if (response.status === 403) throw new PanelClosed('sign-in');
  if (response.status === 404 || response.status === 409) throw new PanelClosed('no-role');
  const problem = `The panel asked ${response.url}: ${response.status}`;
  throw response.status === 400 ? new NotAccepted(problem) : new Error(problem);
}

export const readMe = () => ask(api.GET('/api/admin/me', { signal: timeout() }));
export const readLines = () => ask(api.GET('/api/admin/lines', { signal: timeout() }));
export const readChecks = () => ask(api.GET('/api/admin/checks', { signal: timeout() }));

/** @param by Whose they are, which has to be whoever is signed in. */
export const saveChecks = (by: string, checks: NewCheck[], takenBack: string[]) =>
  ask(api.POST('/api/admin/checks', { body: { by, checks, takenBack }, signal: timeout() }));

export const readRecordingsOf = (text: string) =>
  ask(api.GET('/api/admin/recordings', { params: { query: { text } }, signal: timeout() }));
export const readCredits = () => ask(api.GET('/api/admin/recordings/credits', { signal: timeout() }));

/** ElevenLabs takes a few seconds, and the server waits up to 45 for it. */
const MAKING_MS = 60_000;

/** Costs credits, but never twice for the same id. */
export const orderRecording = (order: RecordingOrder) =>
  ask(api.POST('/api/admin/recordings', { body: order, signal: AbortSignal.timeout(MAKING_MS) }));

export const chooseRecording = (lineId: string, text: string, hash: string) =>
  ask(api.PUT('/api/admin/spoken', { body: { lineId, text, hash }, signal: timeout() }));

/** @param before Where the page before this one ended. */
export const readHistory = (search: { part?: HistoryPart; words?: string }, before?: string) =>
  ask(
    api.GET('/api/admin/history', {
      params: { query: { ...search, before, zone: Intl.DateTimeFormat().resolvedOptions().timeZone } },
      signal: timeout(),
    }),
  );

export const readPeople = () => ask(api.GET('/api/admin/people', { signal: timeout() }));

/** @param address All of it. */
export const findPeople = (address: string) =>
  ask(api.POST('/api/admin/people/find', { body: { address }, signal: timeout() }));

/** The last sign-in is more than ten minutes ago. */
export type RoleAnswer = RoleOutcome | 'sign-in-again';

export const giveRole = (learner: string, name: string, role: Role) =>
  askAboutRole(
    api.PUT('/api/admin/people/{learner}', {
      params: { path: { learner } },
      body: { name, role },
      signal: timeout(),
    }),
  );

export const takeRole = (learner: string) =>
  askAboutRole(
    api.DELETE('/api/admin/people/{learner}', { params: { path: { learner } }, signal: timeout() }),
  );

export const signOutPerson = (learner: string) =>
  ask(api.POST('/api/admin/people/{learner}/sign-out', { params: { path: { learner } }, signal: timeout() }));

/** Being an admin isn't enough for these, so the panel stays open. */
async function askAboutRole(
  request: Promise<{ data?: { result: RoleOutcome }; response: Response }>,
): Promise<RoleAnswer> {
  const answer = await request;
  return answer.response.status === 403 ? 'sign-in-again' : (await ask(Promise.resolve(answer))).result;
}
