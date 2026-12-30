# 19. Vercel starts the emails, every hour

Accepted, 30 December 2026

## Context

[Reminders](../design/reminders.md) go out in the evening of each learner, so something has to look every hour who is next. The container sleeps when nobody uses the site, so it can't keep the time itself.

## Decision

A [Vercel Schedule](https://vercel.com/docs/schedules) in `vercel.json` sends `POST /api/emails/send` every hour, with the secret in `CRON_SECRET`. Anyone else gets a 401. The container and the code are the ones that answer all other requests.

## Considered instead

- **A timer inside the API,** like the one that forgets old codes. It only runs while someone uses the site, which is no help for people who stay away.
- **Vercel's Cron Jobs.** On the free plan they run once a day, which is evening for only some people.
- The design lists [more](../design/reminders.md#considered-instead), such as GitHub Actions.

## Consequences

- Schedules are in public beta, so they can change.
- Each run wakes the database. That's about 15 of its 100 free hours a month.
- A run can start up to 15 minutes late, and one can be missing. The API has to look at who is due now, never at which run it is.
- On `dev`, schedules start switched off. `vercel schedules invoke emails --git-branch dev` starts one run.
