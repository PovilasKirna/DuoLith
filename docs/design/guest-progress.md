# Saving a guest's progress

Agreed, 29 December 2026. Step 4 of the [plan](../plan.md). The [steps](#steps-one-pull-request-each) say what is built.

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
    B->>A: POST /api/progress/events (the oldest events, up to 200)
    A->>D: Lock the learner, skip ids it already has, apply the rest
    A-->>B: The learner's progress and its revision
    B->>B: Take those events out of the outbox
```

**The outbox** is in the browser's storage, one entry per event, so two tabs can't overwrite each other's. It's sent when a lesson, the first questions or the placement test ends or is left early, when the page is hidden, and when the app opens. If sending fails, the events stay and go first the next time.

**Settings go through the outbox too**: the daily goal, sound, vibration, and the first-visit answers (reason for learning and starting level). Each event holds all of them, so the last one counts. An answer from the API can't undo a change that hasn't been sent.

**Order matters.** A wrong answer and then a right one leaves a word stronger than the other way round. So:

- A browser numbers its events, so they stay in order when its clock is set back. The time and day of an event are what the clock says, the same as the app itself counts with.
- One tab sends at a time, using a [Web Lock](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API). It sends the oldest events first, at most 200, and waits for the answer before sending more. Every browser that can show the app has Web Locks, but not on an address without https. There, nothing goes into the outbox and progress stays in the browser.
- The API applies events by time. Nearly always, the new ones are later than those it has, and it only adds them. If one is earlier, because it comes from a second device or a clock was wrong, the API works everything out again from the whole history. After 50,000 answers that takes about 0.3 seconds.

**The streak is counted in the browser**, as it is now, from the XP of each day that the API returns. Only the browser knows which day it is for the learner, so the API never needs their time zone.

**Taking over the server's progress:** each change on the server raises the learner's revision. The browser ignores a revision older than the one it has, and takes over a newer one only when the outbox is empty. So neither a slow answer nor an unsent event undoes anything on screen.

## What happens when

| Case | Result |
| --- | --- |
| The connection drops during a lesson | The lesson goes on. The outbox is sent later |
| The same events arrive twice | Every event has an id made by the browser. The second one is skipped |
| The answer to an import gets lost | The browser sends it again with the same id, and gets the progress. Until then it sends no events |
| Two tabs want to send | The Web Lock lets one send, and it sends the events of both |
| A request seemed lost, but arrives after its retry | Its events are already known, so they're skipped |
| More than 200 events are waiting | They go in batches. Each batch leaves the outbox when the API has it |
| Events arrive days later | XP counts for the day the lesson ended for the learner, so a streak isn't lost |
| The API refuses a batch, because an event in it makes no sense | That's a bug in the browser's code. Nothing of the batch is saved. The browser sends its events one at a time and drops the ones that are refused, so one bad event can't hold up the rest. Then it takes over the API's progress, which doesn't have the refused event |
| The device clock is wrong | A time in the future counts as the moment it arrived. An import leaves out days that haven't come yet anywhere |
| A line or lesson has left the course | Its history is kept, and it's left out of reviews |
| The cookie is gone, but not the browser's storage | The guest key brings back the same learner |
| The storage is gone, but not the cookie | The app gets the progress from the server when it opens |
| The server has lost the guest, but the browser still has the progress | The key makes a new learner, whose revision is lower than the browser's. The browser sends what it has as an import, with the events that were waiting already in it. It keeps those events until the server has the import, and then drops them. So the progress is kept, but not what the learner answered in the last few exercises. That is only for statistics, and a server never forgets a guest by itself |
| Storage and cookie are both gone | The learner starts again. Only an account can prevent that |

## Who the guest is

Opening the site creates nothing on the server. The browser makes a random **guest key** and stores it, and every tab uses the same one. When there's something to save and the browser has no cookie that the API knows, it first sends the key with an empty list of events. The API creates a learner for a key it doesn't know, and finds the learner of a key it does. So a first request that is repeated, because its answer got lost, still ends up at the same learner. The events are checked first, so a refused request creates nobody.

The answer sets a cookie, `__Host-learner`: `HttpOnly`, `Secure`, `SameSite=Lax`, with the path `/`. It's an ASP.NET Core authentication cookie holding only the learner's id and a stamp, and later requests use that. Signing in later links an account to the same learner, and its guest key stops working. Until then, anyone who has the key can see that guest's progress, so the API stores only a hash of it and never logs it.

The container stops when nobody uses it, so the keys that protect the cookie are kept in Postgres. Otherwise every restart would log all guests out. Browsers send the cookie to every address of the app, but only the progress endpoints read or renew it. The course is the same for everyone, and shared caches keep it.

Other sites run under `povilaskirna.com`, and browsers count them as the same site. The prefix `__Host-` keeps them from setting this cookie. `SameSite` doesn't stop their requests, so the API refuses every change that a page of another address asks for, and reading progress too.

The learner has the same stamp. Signing in will give them a new one, which ends the cookies from before.

Without a cookie, or with one that has expired, has another stamp or whose learner is gone, the API answers 401. The browser keeps the events, and starts with its guest key the next time.

The app asks for its progress each time it opens. That's how a browser whose storage was cleared, as Safari does after a week without a visit, gets everything back: the cookie is still there.

## Tables

| Table | Holds |
| --- | --- |
| `learners` | Id, hash of the guest key, revision, created and last seen, daily goal, sound and vibration settings, first-visit answers, when they were marked as deleted, hearts, when the next heart comes, how many events the history has, and when the last one happened |
| `answers` | Event id, position in the history, learner, item, practice or not, right or wrong, first try in that lesson or not, when. Practice matters because a mistake in it costs no heart, and answers from unfinished lessons count too. Also the lesson, the course version on their screen, the kind of exercise and [what the learner answered](#what-people-answer) |
| `placement_answers` | Event id, position in the history, learner, item, right or wrong, when, the course version, the kind of exercise and what the learner answered. The placement test costs no hearts and isn't practice, so these change no progress |
| `finished_lessons` | Event id, position in the history, learner, lesson or kind of practice, course version, mistakes, XP, when, and the learner's calendar day. Also which lesson of its step it was, of how many, and whether it was the hard one |
| `settings_changes` | Event id, learner, all settings, when. Its ids keep a late copy of an old change from undoing a newer one |
| `known_changes` | Event id, learner, word, known or taken back, when |
| `item_memory` | Learner, item, strength 0 to 5, when it's due, and when they said that they know it |
| `lessons_done` | Learner, step, how many times, and when it turned to gold |
| `step_parts` | Learner, a step that is started and not done, how many lessons of it are finished |
| `daily_xp` | Learner, calendar day, XP |
| `imports` | Import id, learner, the progress from before this existed exactly as the browser had it, when |

`answers`, `finished_lessons`, `known_changes` and `settings_changes` are the history. It goes by time. Two events can have the same time, so the position says which was saved first. `item_memory`, `lessons_done`, `step_parts`, `daily_xp` and the hearts are the state: each event updates them, so opening the app is a quick read.

Progress from before this existed has totals but no events. The import fills the state with those totals, and `imports` keeps them as the starting point. Working the state out again means starting from the import, if there is one, and applying the history in order. The import is corrected in the same way as when it arrived, and each lesson uses the course version it was saved with.

## What people answer

To see which lines are too hard, or marked too strictly, it isn't enough to know that an answer was wrong. So each one is saved with the kind of exercise and what the learner answered: the words they typed or put together, the ending or letter they picked, or the id of the word they picked. For matching pairs it's only the kind of exercise, and only for words that are new to the learner.

- It never changes progress, and nothing in the app shows it.
- People can type anything, also about themselves. At most 200 letters are kept. The page about what we save (`/privacy`) says so. When we save something new, or keep it differently, change that page in the same pull request. Erasing someone's data erases this too.
- The server takes any name for a kind of exercise. An answer mustn't get lost because the browser has a newer kind.
- Answers from before this have no exercise and no text.

The admin panel shows [the wrong answers that several people gave](course-editor.md#see-what-goes-wrong), but only those to a line as it is now, from `insights.current_answers`. Seven more views are for looking at everything. Open the SQL editor of the database in Neon, and pick the branch of the live or the test site:

| Query | Shows |
| --- | --- |
| `SELECT * FROM insights.lines` | Every line with how often the first try was right and the most common mistake, the hardest first |
| `SELECT * FROM insights.wrong_answers` | Wrong answers that many people gave. One of these can be a right answer that the course doesn't know yet |
| `SELECT * FROM insights.weeks` | Each week's learners, how many are new or came back from the week before, lessons finished, and how often a first try was right |
| `SELECT * FROM insights.line_weeks WHERE line = 'p-skanu'` | One line week by week, to see if changing it helped |
| `SELECT * FROM insights.answers ORDER BY answered_at DESC` | Every answer, the newest first |
| `SELECT * FROM insights.reports` | The mistakes that learners report: the line, what they say is wrong, and what they had answered, the newest first |
| `SELECT * FROM insights.emails` | [How each email does](reminders.md#how-each-email-does), week by week: sent, opened the app, codes used, and lessons after a reminder |

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/progress` | The learner's progress. 204 for someone new. Counts as a visit, noted at most once a day |
| `POST /api/progress/events` | Up to 200 events: an answer, one in the placement test, a finished lesson, or changed settings. With the guest key it also sets the cookie, and the list can then be empty. Returns the new progress and its revision. The browser can say whose events they are. If the cookie belongs to someone else by then, it gets a 409 and nothing is saved |
| `POST /api/progress/import` | Takes over progress that a browser saved before this existed. Works once, and only for a learner without history. The browser gives the import an id, so sending the same one again changes nothing and returns the progress. A learner who already has other progress gets a 409 |

An address can create 100 guests an hour, so nobody can easily fill the free database with them. Each container counts for itself. A browser that gets a 429 keeps its events and tries again the next time.

## The same rules in two languages

XP, hearts and reviews are in `web/src/engine/progress.ts`. The API needs them in C#, and the browser keeps its copy to update the screen at once. To stop the two from drifting apart, one JSON file of cases (progress, event, expected progress) is run by the tests of both.

## Considered instead

- **Send the whole progress and save it as it is.** Much less work. But two tabs overwrite each other, there's no history to learn from, and the API would accept any total, which [the plan](../plan.md) rules out.
- **Ask the API after every answer.** One copy of the rules, but each exercise would wait for the network, and a dropped connection would end the lesson.

## Settled

- **The API trusts the browser on whether an answer was right.** Exercises are put together in the browser, so checking again would mean moving that to C# too. Cheating only fools the cheater while there are no leaderboards.
- **Nobody's progress is ever removed.** A guest who doesn't come back for 12 months is only marked as deleted. That happens when a new guest is made, so nothing has to run on a schedule. Coming back takes the mark away, and everything is still there. The database refuses to remove a learner with anything saved for them. The one exception is a person who asks us to [erase their data](sign-in.md#signing-out-and-deleting).
- **Every answer is kept**, not only the totals. They show which lines people get wrong, and allow better review timing later.

## Steps, one pull request each

1. The rules in C#, with the shared cases. *Built.*
2. Tables for the history and the totals, finding a learner by guest key, and reading progress. *Built.*
3. Saving a batch of events. *Built.* Tests: the same batch twice, two first requests at once, and a mistake in practice.
4. `GET /api/progress` and `POST /api/progress/events`, with the cookie and the limit on new guests. *Built.*
5. Settings, as an event of their own. *Built.*
6. The import endpoint, tested with later events on top of it. *Built.*
7. The outbox in the browser, and taking over the server's progress. A browser that already has progress sends the import first, and sends no events and takes nothing over until that has worked. Tests: that order, two tabs, more than 200 events, a refused event, and an answer that comes too late. *Built.*
8. Marking guests who haven't come back for 12 months as deleted. *Built.*
9. What people answer, also in the placement test: the API, the browser, and views to read it with. *Built.*
