# Sending the reminders

Agreed, 30 December 2026. Comes after steps 5 and 6 of [signing in](sign-in.md#steps-one-pull-request-each), because it needs accounts and the code that sends emails. The emails themselves are in `emails/templates/`.

## Why

A streak is easy to forget, and after a break it's hard to start again. An email at the right moment helps, but only for people who want one.

**This does:** three emails that people switch on, a page to choose them, a link in each to switch it off, and a welcome when someone makes an account.

**This doesn't:** push notifications, emails to guests (they have no address), news, or a time that people pick themselves.

## The emails

Everything goes by the learner's own time. The hours are the same for everyone.

| Email | Who gets it | When | At most |
| --- | --- | --- | --- |
| Streak reminder | A streak of two days or more, and no lesson finished today | From 19:00 to 22:00 | Once a day |
| Weekly summary | A lesson finished on at least one day of last week, Monday to Sunday | Monday, from 08:00 to 12:00 | Once a week |
| Been away | The last day with a lesson was 14 to 16 days ago | From 17:00 to 20:00 | Once for each break |
| Welcome | Everyone who makes an account | Straight away | Once |

The first three are off until someone switches them on. The welcome isn't a reminder, so it needs no switch.

They go to one address: the one that gets the codes, or the one from Google if there is no other. The page with the choices shows which. That's different from the [emails that protect an account](sign-in.md#emails-about-the-account), which go to both. They come from `gandrius@povilaskirna.com`, like the codes.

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
        A->>D: Note the learner, the kind and the day
        A->>R: Send
        R-->>A: Sent, and how many emails were used today
    end
```

**The hour.** [Vercel Schedules](https://vercel.com/docs/schedules/limits) are in public beta. On the free plan they can run every 15 minutes, up to 5,000 times a month, and start up to 15 minutes late. Once an hour is about 740 times. Each run also wakes the database for about five minutes. That's about 15 of its [100 free hours](https://neon.com/docs/introduction/plans) a month, and every 15 minutes would take about 60.

**The time zone.** A streak ends at midnight where the learner is, and until now [only the browser knew when that is](guest-progress.md#how-it-works). So the browser sends the name of its time zone, such as `Europe/Vilnius`, when someone switches an email on. It sends it again when the app opens or comes back to the front, at most every five minutes, because the app doesn't know which device was used last. We save it only for people who have an email switched on.

**Sending once.** The API notes each email before it sends it: the learner, the kind and a day. The day is today for the streak, the Monday for the summary, and the last day with a lesson for "been away". The table takes each note only once, so two runs at the same time can't both send. If Resend says no, the note goes away and the next run tries again. If we never hear back, the note stays and the email isn't tried again. One missing reminder is better than two of the same.

**Leaving room for the codes.** Resend's free plan allows 100 emails a day and 3,000 a month, and the sign-in codes need some of those. Each answer from Resend [says how many were used](https://resend.com/docs/api-reference/rate-limit), codes included. So a run sends one email after the other, streaks first, and stops when the answer says 50 today or 2,500 this month. The first answer of a day can come without the numbers. Then the run goes on. The rest is for codes and account emails. A later run has to send one to find out, so it can go a few over. When a run stops like this, it writes a warning to the log. That's the sign to pay for Resend or to send less.

**What the summary counts.** Days and XP come from `daily_xp`. New lines are those answered for the first time that week, without the ones an import already had. Lines to review are the ones that are due and still in the course. "Been away" shows the short line that the learner knows best, and a sentence rather than a word. If they know none, no email goes out.

## Switching off

The link in the email opens a page of the site that says what will be switched off, with one button. Opening the link alone changes nothing, because some mail programs open every link to check it. Nobody has to sign in. The page then offers to switch off the others too. Switching on again is on the Notifications page and needs a sign-in, so that the key from an email can only ever switch something off.

Gmail, Yahoo and others also show their own unsubscribe button. For that, each of the three emails has the headers `List-Unsubscribe` and `List-Unsubscribe-Post`, and [the mail service sends a POST](https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails) to the API. It has no `Origin`, so the check against other sites lets it through.

The link has a random key that belongs to the account and only does this. It never expires, so the link in an old email still works. An unknown key gets the same answer as a real one.

## How each email does

Resend can count clicks, but then every link goes through another address first, and it notes who clicked. People should see where a link goes, so its click tracking is off for `povilaskirna.com`. We count for ourselves, for every email and not only the reminders. It's a number for each email, day and thing that happened, and never says who:

| Counted | Where |
| --- | --- |
| Sent, or not sent | `CountedEmails`, which every email goes through |
| Someone came with the button, or with the small link below the card | The links add `?email=StreakEnds&link=button`. The app sends that to the API when it opens, and takes it off the address |
| A code was used | Where every code ends, `EmailCodeStore.UseAsync` |

A new email needs nothing extra. `MainButton` and `QuietLink` add the name by themselves, and a test checks every link. Emails about safety have no links, so for them it's only sent or not. The names are in old emails, so they stay.

`SELECT * FROM insights.emails` shows it week by week. For the reminders it also shows how many people finished a lesson within a day. That comes from what we save anyway. Some of them would have done one without a reminder, so compare weeks with each other and don't read it as what the reminder did.

Mail programs that open links to check them usually don't run the app, so they rarely count. Anyone can send the request, so the numbers are only good for spotting trends.

## What happens when

| Case | Result |
| --- | --- |
| A run doesn't happen | The next one catches up, as long as it's still in the hours above. A streak reminder after 22:00 would only annoy |
| Resend says no, for example because it's busy | The note goes away, and the next run tries again |
| Resend doesn't answer, has an error of its own, or the API stops halfway | The note stays, and that one email isn't tried again. It may or may not have arrived. The run stops, because the others would probably get lost the same way. The next run goes on with them |
| More than 50 codes are needed on a day with 50 reminders | The last ones fail, as they would after 100 codes without reminders. The warning in the log comes before that |
| One email fails for a reason of its own | It goes to the log, and the others are still sent |
| They finish a lesson just before the run | No reminder. The API looks right before each email |
| They finished a lesson offline, and it hasn't been sent yet | They get a reminder they didn't need. The API can't know |
| They always practise after 19:00 | They get one every evening. They can switch it off, and a time of their own could come later |
| They travel | The time zone changes when the app opens there. Until then the old one counts |
| The browser sends a time zone that the API doesn't know | UTC |
| They switch it off while a run is sending | One last email can still arrive |
| The address doesn't exist, or they mark the email as spam | Resend [stops sending to it](https://resend.com/docs/dashboard/emails/email-suppressions) by itself, sign-in codes too. So people who mark a reminder as spam get no more codes until we take the address off Resend's list. An easy way to switch reminders off makes that rarer |
| They delete the account | No more emails. Signing in brings everything back, the choices too. When we erase someone for good, the choices, the key and the notes of what was sent go too |
| The welcome fails | It isn't sent again. Nobody misses it. Signing in waits three seconds for it at most |

## Tables

| Table | Holds |
| --- | --- |
| `email_choices` | User, when each of the three was switched on (empty when it's off), the time zone, and the key for switching off. The time also shows that they agreed, and since when |
| `sent_emails` | User, kind, day, and when it was noted. One row for each user, kind and day |
| `email_counts` | Email, what happened, day, and how often. Nothing about the user |

The first two go when the account is erased.

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/account/emails` | The address, and which emails are on |
| `PATCH /api/account/emails` | Saves what was switched and the time zone, and answers like the one above. Only what changed is sent. Otherwise an old page could switch on again what a link had switched off |
| `PUT /api/account/emails/time-zone` | Saves where the learner is now, if they have an email switched on. For anyone else it does nothing |
| `POST /api/emails/off/{key}/{kind}` | Switches one kind off (`streak`, `week` or `away`), or `all`. Safe to repeat |
| `GET /api/emails/off/{key}/{kind}` | Goes to the page with the button, `/emails/off/{key}/{kind}`, for mail programs that open the header's address |
| `POST /api/emails/opened/{email}/{link}` | Counts that someone came with the `button` or the `footer` link of an email |
| `POST /api/emails/send` | One run. Only with the secret that Vercel sends, `CRON_SECRET`; otherwise a 401. Answers with how many were sent |

## The test site

Schedules on `dev` start switched off, so the test site sends nothing by itself. We can start a run there by hand. It has its own database, so it only knows test accounts.

## Considered instead

- **Note each email after sending it, and let Resend's [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) stop the second one.** Resend forgets the key after 24 hours, and says no when the text has changed in between, as the summary's can.
- **Vercel's Cron Jobs.** They're older and out of beta, but run once a day on the free plan. One time for everybody is the evening in Vilnius and still morning in Chicago. Vercel is also replacing them with Schedules.
- **Give Resend the emails in the morning, to send in the evening.** Then each finished lesson would have to cancel one, and that needs a key that can do more than send.
- **A command in its own container, started by Schedules.** No endpoint and no secret, but every deployment would build a second image.
- **GitHub Actions as the clock.** It starts late or not at all when GitHub is busy.
- **Switch off as soon as the link opens.** One tap less, but a mail program that checks links would do it for them.
- **An address of their own for reminders.** Resend keeps one list of blocked addresses for the whole account, so it wouldn't protect the codes.

## Steps, one pull request each

1. The schedule, with an endpoint that only counts who would get an email, and a decision record. Checks first that a schedule reaches the container on the free plan, and that the container knows the time zones. It needs `CRON_SECRET` in Vercel's settings.
2. The two tables and the choices. Tests: a new account has everything off, an unknown time zone, and a deleted account.
3. The streak reminder, with the headers and the endpoints for switching off. Tests: 18:59 and 19:00, both changes of the clock, New York and Vilnius in the same run, a lesson finished today, two runs at once, a no from Resend, no answer from Resend, an answer that says 50, and a POST without `Origin`.
4. The weekly summary, "been away" and the welcome. Tests: a week without lessons, an import, and one email for each break.
5. The page for switching off, and then the Notifications page. That one comes last, so nobody can switch on something that doesn't work yet. The page that says what we save gets the time zone and the choices. Then the count of how each email does.
