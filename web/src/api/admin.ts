import { api, type Schema, timeout } from './client';

export type Me = Schema<'MemberResponse'>;
export type Right = Schema<'Right'>;
export type AdminLine = Schema<'AdminLine'>;
export type AdminTopic = Schema<'AdminTopic'>;
/** One line with everything about it, for whoever corrects it. */
export type LineToEdit = Schema<'LineResponse'>;
export type WrittenLine = Schema<'WrittenLine'>;
export type LinePreview = Schema<'LinePreview'>;
/** What an ending drill can teach. */
export type DrillRule = Schema<'DrillRule'>;
export type LineProblem = Schema<'LineProblem'>;
export type LineEvent = Schema<'LineEventResponse'>;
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
/** A key for Claude, without what opens the door. */
export type Key = Schema<'KeyResponse'>;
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

/** @param inTalksBy For a line of a talk: whose voice it has to be. */
export const readRecordingsOf = (text: string, inTalksBy: Voice | null) =>
  ask(
    api.GET('/api/admin/recordings', {
      params: { query: { text, inTalksBy: inTalksBy ?? undefined } },
      signal: timeout(),
    }),
  );
export const readCredits = () => ask(api.GET('/api/admin/recordings/credits', { signal: timeout() }));

/** ElevenLabs takes a few seconds, and the server waits up to 45 for it. */
const MAKING_MS = 60_000;

/** Costs credits, but never twice for the same id. */
export const orderRecording = (order: RecordingOrder) =>
  ask(api.POST('/api/admin/recordings', { body: order, signal: AbortSignal.timeout(MAKING_MS) }));

type Choice = { lineId: string; text: string; hash: string; inTalksBy: Voice | null };
export const chooseRecording = (choice: Choice) =>
  ask(api.PUT('/api/admin/spoken', { body: choice, signal: timeout() }));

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

export const readKeys = () => ask(api.GET('/api/admin/keys', { signal: timeout() }));

/**
 * Being an admin isn't enough for this, so the panel stays open when the last sign-in is too long ago.
 * @param by Whose key it is, which has to be whoever is signed in.
 */
export async function makeKey(by: string, name: string): Promise<Schema<'NewKeyResponse'> | 'sign-in-again'> {
  const answer = await api.POST('/api/admin/keys', { body: { by, name }, signal: timeout() });
  if (answer.response.status !== 403) return ask(Promise.resolve(answer));
  // It's also a 403 for someone who is only an editor now. Signing in again wouldn't help them.
  if (!(await readMe()).rights.includes('use-claude')) throw new PanelClosed('no-role');
  return 'sign-in-again';
}

export const endKey = (id: string) =>
  ask(api.DELETE('/api/admin/keys/{id}', { params: { path: { id } }, signal: timeout() }));

/** @returns Null when the draft has no such line. */
export async function readLine(id: string): Promise<LineToEdit | null> {
  const answer = await api.GET('/api/admin/lines/{id}', { params: { path: { id } }, signal: timeout() });
  return answer.response.status === 404 ? null : ask(Promise.resolve(answer));
}

export const readDrillRules = () => ask(api.GET('/api/admin/rules', { signal: timeout() }));

export const previewLine = (id: string, line: WrittenLine) =>
  ask(api.POST('/api/admin/lines/preview', { body: { id, line }, signal: timeout() }));

/** The line as it is now. It isn't saved when someone else was first, or when nobody can change the course here. */
export type LineAnswer = { outcome: 'saved' | 'changed-since'; line: LineToEdit } | { outcome: 'off' };

/** @param version The one that was on the screen. */
export const changeLine = (id: string, version: number, line: WrittenLine, isHeld: boolean) =>
  askAboutLine(
    api.PUT('/api/admin/lines/{id}', {
      params: { path: { id } },
      body: { version, line, isHeld },
      signal: timeout(),
    }),
  );

/** What an editor decides about a topic. */
export type TopicPlan = Schema<'WrittenTopic'>;
/** `not-possible` is when there's no such place any more, or learners have the topic by now. */
export type TopicOutcome = Schema<'TopicProblem'>;

/** @returns The id of the new topic, or why there is none. */
export async function addTopic(topic: TopicPlan): Promise<{ id: string } | TopicOutcome> {
  const answer = await api.POST('/api/admin/topics', { body: topic, signal: timeout() });
  return refusalOf(answer) ?? ask(Promise.resolve(answer));
}

/** @param seen The topic as it was on the screen. */
export async function changeTopic(
  id: string,
  seen: TopicPlan,
  topic: TopicPlan,
): Promise<'saved' | TopicOutcome> {
  const answer = await api.PUT('/api/admin/topics/{id}', {
    params: { path: { id } },
    body: { seen, topic },
    signal: timeout(),
  });
  const refusal = refusalOf(answer);
  if (!refusal) await ask(Promise.resolve(answer));
  return refusal ?? 'saved';
}

export type LineInList = Schema<'LineInList'>;
export type PreviewInList = Schema<'PreviewInList'>;

/**
 * What the rules and the dictionary make of many lines together, in the same order.
 * @returns Null when the topic or one of the lessons isn't there any more.
 */
export async function previewLines(topicId: string, lines: LineInList[]): Promise<PreviewInList[] | null> {
  const answer = await api.POST('/api/admin/topics/{id}/lines/preview', {
    params: { path: { id: topicId } },
    body: { lines },
    signal: timeout(),
  });
  return answer.response.status === 404 ? null : ask(Promise.resolve(answer));
}

/** Adds all of them or none. A second time does nothing, because their lessons have them by then. */
export async function addLines(topicId: string, lines: LineInList[]): Promise<'added' | TopicOutcome> {
  const answer = await api.POST('/api/admin/topics/{id}/lines', {
    params: { path: { id: topicId } },
    body: { lines },
    signal: timeout(),
  });
  const refusal = refusalOf(answer);
  if (!refusal) await ask(Promise.resolve(answer));
  return refusal ?? 'added';
}

/** As many as the server takes at once. */
const MOST_READY = 500;

/**
 * Says that lines of a topic are ready for learners.
 * @returns How many of them are ready now. One that someone has changed since then stays as it is.
 */
export async function markReady(topicId: string, lines: AdminLine[]): Promise<number | TopicOutcome> {
  let number = 0;
  for (let from = 0; from < lines.length; from += MOST_READY) {
    const part = lines.slice(from, from + MOST_READY).map(({ id, version }) => ({ id, version }));
    const answer = await api.POST('/api/admin/topics/{id}/ready', {
      params: { path: { id: topicId } },
      body: { lines: part },
      signal: timeout(),
    });
    const refusal = refusalOf(answer);
    if (refusal) return refusal;
    number += (await ask(Promise.resolve(answer))).number;
  }
  return number;
}

const refusalOf = ({ error, response }: { error?: unknown; response: Response }) =>
  response.status === 409 ? (error as Partial<Schema<'TopicConflict'>> | undefined)?.problem : undefined;

export type NewLine = Schema<'NewLineRequest'>;

/** The answer has the id of the line. */
export const addLine = (line: NewLine) =>
  askAboutLine(api.POST('/api/admin/lines', { body: line, signal: timeout() }));

/** Out of the course, or back into it. */
export function takeOutLine(id: string, version: number, isOut: boolean) {
  const options = { params: { path: { id }, query: { version } }, signal: timeout() };
  return askAboutLine(
    isOut ? api.DELETE('/api/admin/lines/{id}', options) : api.POST('/api/admin/lines/{id}/restore', options),
  );
}

type Refusal = Partial<Schema<'LineConflict'>>;

async function askAboutLine(
  request: Promise<{ data?: LineToEdit; error?: unknown; response: Response }>,
): Promise<LineAnswer> {
  const answer = await request;
  const refusal = answer.response.status === 409 ? (answer.error as Refusal | undefined) : undefined;
  if (refusal?.isEditingOff) return { outcome: 'off' };
  if (refusal?.line) return { outcome: 'changed-since', line: refusal.line };
  return { outcome: 'saved', line: await ask(Promise.resolve(answer)) };
}

/** The dictionary doesn't have a word, but it's right. @returns False when nobody can change the course here. */
export async function allowWord(word: string): Promise<boolean> {
  const answer = await api.POST('/api/admin/words', { body: { word }, signal: timeout() });
  if ((answer.error as Refusal | undefined)?.isEditingOff) return false;
  await ask(Promise.resolve(answer));
  return true;
}

export type CourseChanges = Schema<'CourseChanges'>;
export type CourseChange = Schema<'CourseChange'>;
export type ChangedTopic = Schema<'ChangedTopic'>;
export type ReleaseSummary = Schema<'ReleaseSummary'>;

export const readChanges = () => ask(api.GET('/api/admin/changes', { signal: timeout() }));
export const readReleases = () => ask(api.GET('/api/admin/releases', { signal: timeout() }));

/** The number of the version that's live now, or why nothing happened. */
export type ReleaseAnswer = number | 'changed-since' | 'off';

/** @param seen What was on the screen, so that nothing goes out that nobody saw. */
export const releaseCourse = (seen: string, note: string) =>
  askAboutRelease(api.POST('/api/admin/releases', { body: { seen, note }, signal: timeout() }));

export const goBackTo = (number: number) =>
  askAboutRelease(
    api.POST('/api/admin/releases/{number}/live', { params: { path: { number } }, signal: timeout() }),
  );

async function askAboutRelease(
  request: Promise<{ data?: { number: number }; error?: unknown; response: Response }>,
): Promise<ReleaseAnswer> {
  const answer = await request;
  const refusal =
    answer.response.status === 409
      ? (answer.error as Partial<Schema<'ReleaseConflict'>> | undefined)
      : undefined;
  // Without a reason, it's someone else who is signed in now.
  if (refusal?.isEditingOff !== undefined) return refusal.isEditingOff ? 'off' : 'changed-since';
  return (await ask(Promise.resolve(answer))).number;
}

export type Answers = Schema<'AnswersResponse'>;
export type WrongAnswer = Schema<'WrongAnswerResponse'>;
export type DecidedAnswer = Schema<'DecidedAnswerResponse'>;
export type DecisionAnswer = 'saved' | 'off' | 'changed-since';

export const readAnswers = () => ask(api.GET('/api/admin/answers', { signal: timeout() }));

export async function decideAnswer(
  { line, given }: WrongAnswer | DecidedAnswer,
  isAccepted: boolean,
): Promise<DecisionAnswer> {
  const body = { lineId: line.id, version: line.version, given, isAccepted };
  const answer = await api.POST('/api/admin/answers/decisions', { body, signal: timeout() });
  if ((answer.error as Partial<Schema<'AnswerConflict'>> | undefined)?.isEditingOff) return 'off';
  // The line has changed, or it's gone. If it's the role that is gone, reading the list says so.
  if (answer.response.status === 404 || answer.response.status === 409) return 'changed-since';
  await ask(Promise.resolve(answer));
  return 'saved';
}

/** One week of all learners together. It begins on a Monday. */
export type Week = Schema<'WeekResponse'>;
/** One line in one kind of exercise, with how often the first try was right. */
export type HardLine = Schema<'HardLineResponse'>;
export type FirstTries = Schema<'FirstTriesResponse'>;

/** The last eight weeks and the one that isn't over yet, the oldest first. */
export const readWeeks = () => ask(api.GET('/api/admin/insights/weeks', { signal: timeout() }));

/** @param weeks How many full weeks count, next to this one. Without it, everything counts. */
export const readHardLines = (weeks?: number) =>
  ask(api.GET('/api/admin/insights/lines', { params: { query: { weeks } }, signal: timeout() }));

/** For each line with enough answers, all kinds of exercise together. */
export const readFirstTries = () => ask(api.GET('/api/admin/insights/first-tries', { signal: timeout() }));
