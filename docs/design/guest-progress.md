# Saving a guest's progress

Draft, 29 December 2026. Step 4 of the [plan](../plan.md). Nothing here is built yet.

## Why

Progress lives only in the browser's storage. Clearing it, or a phone that cleans up old site data, loses everything. Accounts need it on the server too: [a guest can sign in later](../adr/0011-guest-first.md) and keep what they did.

**This does:** save answers, XP, streaks, hearts, reviews and settings for a guest, on one browser.

**This doesn't:** sync between devices, sign anyone in, or work fully offline.

## How it works

The browser keeps working as it does now, so nobody waits for the server between exercises. It also writes down what happened and sends it. The API works out the totals, and its answer replaces the browser's own.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as Postgres
    B->>B: Answer or finished lesson: update the screen, add an event to the outbox
    B->>A: POST /api/progress/events (everything in the outbox)
    A->>D: Lock the learner, skip ids it already has, apply the rest
    A-->>B: The learner's progress
    B->>B: Take those events out of the outbox
```

**The outbox** is a list in the browser's storage, in the order things happened. It's sent when a lesson ends, when the page is hidden, and when the app opens. If sending fails, it stays and goes with the next one. The browser takes over the server's progress only when the outbox is empty, so new answers are never undone on screen.

## What happens when

| Case | Result |
| --- | --- |
| The connection drops during a lesson | The lesson goes on. The outbox is sent later |
| The same events arrive twice | Every event has an id made by the browser. The second one is skipped |
| Two tabs send at once | The learner's row is locked, so one waits for the other |
| Events arrive days later | XP counts for the day the lesson ended for the learner, so a streak isn't lost |
| The device clock is wrong | A time in the future counts as the moment it arrived |
| A line or lesson has left the course | Its history is kept, and it's left out of reviews |
| The cookie is gone, but not the browser's progress | A new guest starts with the progress in the browser |

## Who the guest is

The first event creates a learner and a cookie: `HttpOnly`, `Secure`, `SameSite=Lax`. Opening the site creates nothing. It's an ASP.NET Core authentication cookie holding only the learner's id, so signing in later links an account to the same learner.

The container stops when nobody uses it, so the keys that protect the cookie are kept in Postgres. Otherwise every restart would log all guests out.

## Tables

| Table | Holds |
| --- | --- |
| `learners` | Id, created and last seen, daily goal, sound and vibration settings, first-visit answers, hearts, when the next heart comes |
| `answers` | Event id, learner, item, right or wrong, first try in that lesson or not, when |
| `finished_lessons` | Event id, learner, lesson or kind of practice, course version, mistakes, XP, when, and the learner's calendar day |
| `item_memory` | Learner, item, strength 0 to 5, when it's due |

`answers` and `finished_lessons` are the history. `item_memory` and the hearts are worked out from it, and saved so that opening the app is one quick read. The streak is counted from `finished_lessons`.

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/progress` | The learner's progress. 204 for someone new |
| `POST /api/progress/events` | Up to 200 events. Returns the new progress |
| `PUT /api/progress/settings` | Daily goal, sound, vibration |
| `POST /api/progress/import` | Takes over progress that a browser saved before this existed. Works once, and only for a learner without history |

Creating guests is rate limited, so nobody can fill the free database with them.

## The same rules in two languages

XP, hearts, streaks and reviews are in `web/src/engine/progress.ts`. The API needs them in C#, and the browser keeps its copy to update the screen at once. To stop the two from drifting apart, one JSON file of cases (progress, event, expected progress) is run by the tests of both.

## Considered instead

- **Send the whole progress and save it as it is.** Much less work. But two tabs overwrite each other, there's no history to learn from, and the API would accept any total, which [the plan](../plan.md) rules out.
- **Ask the API after every answer.** One copy of the rules, but each exercise would wait for the network, and a dropped connection would end the lesson.

## Questions to settle

1. **Do we trust the browser on whether an answer was right?** Exercises are put together in the browser, so checking again means moving that to C# too. *Suggestion:* trust it. Cheating only fools the cheater while there are no leaderboards.
2. **How long do we keep a guest who doesn't come back?** *Suggestion:* delete after 12 months.
3. **Do we keep every answer, or only the totals?** *Suggestion:* keep them. They show which lines people get wrong, and allow better review timing later.

## Steps, one pull request each

1. The rules in C#, with the shared cases.
2. Tables, guest cookie and `GET /api/progress`.
3. Saving events and settings.
4. The outbox in the browser, and taking over the server's progress.
5. The import, tested with progress saved by today's version.
