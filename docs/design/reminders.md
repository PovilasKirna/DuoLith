# Sending the reminders

Proposed, 30 December 2026. Comes after steps 5 and 6 of [signing in](sign-in.md#steps-one-pull-request-each), because it needs accounts and the code that sends emails. The emails themselves are in `emails/templates/`.

## Why

A streak is easy to forget, and after a break it's hard to start again. An email at the right moment helps, but only for people who want one.

**This does:** three emails that people switch on, a page to choose them, a link in each to switch it off, and a welcome when someone makes an account.

**This doesn't:** push notifications, emails to guests (they have no address), news, or a time that people pick themselves.

## The emails

Everything goes by the learner's own time.

| Email | Who gets it | When | At most |
| --- | --- | --- | --- |
| Streak reminder | A streak of two days or more, and no lesson finished today | From 19:00 to 22:00 | Once a day |
| Weekly summary | A lesson finished on at least one day of last week, Monday to Sunday | Monday, from 08:00 to 12:00 | Once a week |
| Been away | The last day with a lesson was 14 to 16 days ago | From 17:00 to 20:00 | Once for each break |
| Welcome | Everyone who makes an account | Straight away | Once |

The first three are off until someone switches them on. The welcome isn't a reminder, so it needs no switch.

They go to one address: the one that gets the codes, or the one from Google if there is no other. The page with the choices shows which. That's different from the [emails that protect an account](sign-in.md#emails-about-the-account), which go to both.

## How it works

Vercel calls the API once an hour. The API looks for people whose time it is, and sends.

```mermaid
sequenceDiagram
    participant V as Vercel Schedules
    participant A as API
    participant D as Postgres
    participant R as Resend
    V->>A: POST /api/emails/send (secret), every hour
    A->>D: Who has it switched on, is in the right hours, and hasn't had it?
    loop Each email, one after the other
        A->>R: Send, with a key made from the learner, the kind and the day
        R-->>A: Sent
        A->>D: Note that it was sent
    end
```

**The hour.** [Vercel Schedules](https://vercel.com/docs/schedules/limits) are in public beta. On the free plan they can run every 15 minutes, up to 5,000 times a month, and start up to 15 minutes late. Once an hour is about 740 times. Each run also wakes the database for about five minutes. That's about 15 of its [100 free hours](https://neon.com/docs/introduction/plans) a month, and every 15 minutes would take about 60.

**The time zone.** A streak ends at midnight where the learner is, and until now [only the browser knew when that is](guest-progress.md#how-it-works). So the browser sends the name of its time zone, such as `Europe/Vilnius`, when someone switches an email on. It sends it again when the app opens somewhere else. We save it only for people who have an email switched on.

**Sending once.** The day in the key is today for the streak, the Monday for the summary, and the last day with a lesson for "been away". The API saves the same three things after sending, and skips what it finds there. If it stops between sending and saving, the next run sends again with the same key. Resend [remembers a key for 24 hours](https://resend.com/docs/dashboard/emails/idempotency-keys) and doesn't send twice. So two runs at the same time do no harm either.

**Leaving room for the codes.** Resend's free plan sends 100 emails a day and 3,000 a month, and a sign-in code must never fail because of a reminder. So the API sends at most 50 of these three a day, streaks first. When it reaches that, it writes a warning to the log. That's the sign to pay for Resend or to send less.

**What the summary counts.** Days and XP come from `daily_xp`. New lines are those answered for the first time that week, without the ones an import already had. Lines to review are the ones that are due and still in the course. "Been away" shows a short line that the learner knows well. If there's none, no email goes out.

## Switching off

The link in the email opens a page of the site that says what will be switched off, with one button. Opening the link alone changes nothing, because some mail programs open every link to check it. Nobody has to sign in. The page then offers to switch it on again, or to switch off the others too.

Gmail, Yahoo and others also show their own unsubscribe button. For that, each of the three emails has the headers `List-Unsubscribe` and `List-Unsubscribe-Post`, and [the mail service sends a POST](https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails) to the API. It has no `Origin`, so the check against other sites lets it through.

The link has a random key that belongs to the account and only does this. It never expires, so the link in an old email still works. An unknown key gets the same answer as a real one.

**Click tracking has to be off.** It's on for `povilaskirna.com` in Resend now, and sends every link through another address first. We don't need to know who clicked, and people should see where a link goes.

## What happens when

| Case | Result |
| --- | --- |
| A run doesn't happen | The next one catches up, as long as it's still in the hours above. A streak reminder after 22:00 would only annoy |
| Resend doesn't answer, or is busy | Nothing is noted, and the next run tries again |
| One email fails for a reason of its own | It goes to the log, and the others are still sent |
| They finish a lesson just before the run | No reminder. The API looks right before each email |
| They finished a lesson offline, and it hasn't been sent yet | They get a reminder they didn't need. The API can't know |
| They always practise after 19:00 | They get one every evening. They can switch it off, and a time of their own could come later |
| They travel | The time zone changes when the app opens there. Until then the old one counts |
| The browser sends a time zone that the API doesn't know | UTC |
| They switch it off while a run is sending | One last email can still arrive |
| The address doesn't exist, or they mark the email as spam | Resend [stops sending to it](https://resend.com/docs/dashboard/emails/email-suppressions) by itself, sign-in codes too. So people who mark a reminder as spam get no more codes until we take the address off Resend's list. An easy way to switch reminders off makes that rarer |
| They delete the account | The choices, the key and the notes of what was sent go too |
| The welcome fails | It isn't sent again. Nobody misses it |

## Tables

| Table | Holds |
| --- | --- |
| `email_choices` | User, when each of the three was switched on (empty when it's off), the time zone, and the key for switching off. The time also shows that they agreed, and since when |
| `sent_emails` | User, kind, day, and when it was sent. One row for each user, kind and day |

Both go when the account goes.

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/account/emails` | The address, and which emails are on |
| `PUT /api/account/emails` | Saves the choices and the time zone |
| `POST /api/emails/off/{key}/{kind}` | Switches one kind off, or all. Safe to repeat |
| `GET /api/emails/off/{key}/{kind}` | Goes to the page with the button, for mail programs that open the header's address |
| `POST /api/emails/send` | One run. Only with the secret that Vercel sends, `CRON_SECRET`; otherwise a 401. Answers with how many were sent |

## The test site

Schedules on `dev` start switched off, so the test site sends nothing by itself. We can start a run there by hand. It has its own database, so it only knows test accounts.

## Considered instead

- **Vercel's Cron Jobs.** They're older and out of beta, but run once a day on the free plan. One time for everybody is the evening in Vilnius and still morning in Chicago. Vercel is also replacing them with Schedules.
- **Give Resend the emails in the morning, to send in the evening.** Then each finished lesson would have to cancel one, and that needs a key that can do more than send.
- **A command in its own container, started by Schedules.** No endpoint and no secret, but every deployment would build a second image.
- **GitHub Actions as the clock.** It starts late or not at all when GitHub is busy.
- **Switch off as soon as the link opens.** One tap less, but a mail program that checks links would do it for them.

## Steps, one pull request each

1. The schedule, with an endpoint that only counts who would get an email, and a decision record. Checks first that a schedule reaches the container on the free plan, and that the container knows the time zones. It needs `CRON_SECRET` in Vercel's settings.
2. The two tables and the choices. Tests: a new account has everything off, an unknown time zone, and a deleted account.
3. The streak reminder, with the headers and the endpoints for switching off. Tests: 18:59 and 19:00, both changes of the clock, New York and Vilnius in the same run, a lesson finished today, two runs at once, a stop between sending and saving, the 51st email, and a POST without `Origin`.
4. The weekly summary, "been away" and the welcome. Tests: a week without lessons, an import, and one email for each break.
5. The Notifications page and the page for switching off. It comes last, so nobody can switch on something that doesn't work yet. The page that says what we save gets the time zone and the choices. Click tracking goes off before this is released.

## Open questions

1. **Are 19:00, 17:00 and Monday 08:00 the right times?** Proposed: yes, the same for everyone. A time of their own can come when people ask for it.
2. **Is it fine to switch click tracking off for the whole domain?** Proposed: yes. It would also stop for anything else that you send from `povilaskirna.com` through Resend.
3. **Should reminders come from an address of their own, such as `labas@povilaskirna.com`?** Proposed: no, `gandrius@povilaskirna.com` for everything. Resend keeps one list of blocked addresses for the account, so another sender wouldn't protect the codes.
