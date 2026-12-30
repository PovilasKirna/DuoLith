import type { EmailChoices, ReminderEmails } from '@/app/services';
import { inTurn } from '@/engine/progress-sync';
import { api, refusal, timeout } from './client';
import type { components } from './schema';

/** Such as "Europe/Vilnius". The emails go by the time there. */
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function readEmails(learner: string): Promise<ReminderEmails | 'signed-out'> {
  const { data, response } = await inTurn(() =>
    api.GET('/api/account/emails', { params: { query: { learner } }, signal: timeout() }),
  );
  if (refusal(response)) return 'signed-out';
  if (!data) throw new Error(`Reading the emails: ${response.status}`);
  return pick(data);
}

export async function saveEmails(
  learner: string,
  changed: Partial<EmailChoices>,
): Promise<ReminderEmails | 'signed-out'> {
  const { data, response } = await inTurn(() =>
    api.PATCH('/api/account/emails', {
      params: { query: { learner } },
      body: { ...changed, timeZone: timeZone() ?? null },
      signal: timeout(),
    }),
  );
  if (refusal(response)) return 'signed-out';
  if (!data) throw new Error(`Saving the emails: ${response.status}`);
  return pick(data);
}

const pick = ({
  address,
  streakReminder,
  weeklySummary,
  beenAway,
}: components['schemas']['EmailChoicesResponse']) => ({
  address,
  choices: { streakReminder, weeklySummary, beenAway },
});

/** After this long, another device can have said that the learner is somewhere else. */
const TELL_AGAIN_AFTER = 5 * 60_000;
let told: { what: string; at: number } | null = null;

export async function tellTimeZone(learner: string) {
  const zone = timeZone();
  const what = `${learner} ${zone}`;
  if (!zone || (told?.what === what && Date.now() - told.at < TELL_AGAIN_AFTER)) return;
  told = { what, at: Date.now() };
  try {
    const { response } = await inTurn(() =>
      api.PUT('/api/account/emails/time-zone', {
        params: { query: { learner } },
        body: { timeZone: zone },
        signal: timeout(),
      }),
    );
    if (!response.ok) told = null;
  } catch {
    told = null;
  }
}

/**
 * The links in our emails say which one they are, such as `/?email=StreakEnds&link=button`. This only counts that someone
 * came, not who. The address is clean afterwards, so a refresh or a shared link doesn't count.
 */
export function countEmailVisit() {
  const address = new URL(window.location.href);
  const [email, link] = ['email', 'link'].map((name) => address.searchParams.get(name));
  if (!email || !link) return;
  address.searchParams.delete('email');
  address.searchParams.delete('link');
  window.history.replaceState(window.history.state, '', address);
  // One that gets lost doesn't matter.
  api
    .POST('/api/emails/opened/{email}/{link}', { params: { path: { email, link } }, signal: timeout() })
    .catch(() => {});
}

/** Also works in a browser that can't keep any progress, and so has no turns. */
export async function switchEmailOff(key: string, kind: string) {
  const send = () =>
    api.POST('/api/emails/off/{key}/{kind}', { params: { path: { key, kind } }, signal: timeout() });
  const { response } = await (navigator.locks ? inTurn(send) : send());
  if (!response.ok) throw new Error(`Switching an email off: ${response.status}`);
}
