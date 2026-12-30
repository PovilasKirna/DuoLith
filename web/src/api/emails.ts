import type { EmailChoices, ReminderEmails } from '@/app/services';
import { inTurn } from '@/engine/progress-sync';
import { api, refusal, timeout } from './client';

/** Such as "Europe/Vilnius". The emails go by the time there. */
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function readEmails(learner: string): Promise<ReminderEmails | 'signed-out'> {
  const { data, response } = await inTurn(() =>
    api.GET('/api/account/emails', { params: { query: { learner } }, signal: timeout() }),
  );
  if (refusal(response)) return 'signed-out';
  if (!data) throw new Error(`Reading the emails: ${response.status}`);
  const { address, streakReminder, weeklySummary, beenAway } = data;
  return { address, choices: { streakReminder, weeklySummary, beenAway } };
}

export async function saveEmails(learner: string, choices: EmailChoices): Promise<'saved' | 'signed-out'> {
  const { response } = await inTurn(() =>
    api.PUT('/api/account/emails', {
      params: { query: { learner } },
      body: { ...choices, timeZone: timeZone() ?? null },
      signal: timeout(),
    }),
  );
  if (refusal(response)) return 'signed-out';
  if (!response.ok) throw new Error(`Saving the emails: ${response.status}`);
  return 'saved';
}

let told: string | null = null;

export async function tellTimeZone(learner: string) {
  const zone = timeZone();
  const now = `${learner} ${zone}`;
  if (!zone || told === now) return;
  told = now;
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

/** Also works in a browser that can't keep any progress, and so has no turns. */
export async function switchEmailOff(key: string, kind: string) {
  const send = () =>
    api.POST('/api/emails/off/{key}/{kind}', { params: { path: { key, kind } }, signal: timeout() });
  const { response } = await (navigator.locks ? inTurn(send) : send());
  if (!response.ok) throw new Error(`Switching an email off: ${response.status}`);
}
