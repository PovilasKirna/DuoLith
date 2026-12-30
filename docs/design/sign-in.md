# Signing in

Proposed, 30 December 2026. Step 5 of the [plan](../plan.md). Three things are [still to decide](#to-decide).

## Why

A guest's progress belongs to one browser. A new phone, or a browser whose data was cleared, starts from nothing. With an account the learner gets everything back, and can use several devices.

**This does:** sign in with Google, keep what the guest did, use several devices, sign out, and delete the account.

**This doesn't:** passwords, profiles, friends, or live updates between two open devices.

## Google first, email later

An emailed link needs a sender address on a domain we own. Without one, [Resend only delivers to our own address](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain), and [Brevo swaps a Gmail sender for one of its own](https://help.brevo.com/hc/en-us/articles/14925263522578). We only have `gandrius.vercel.app`, which is Vercel's domain, so email has to wait for a domain.

Google sign-in works without one. The app only asks who the person is and their email address, so [Google doesn't have to review it](https://support.google.com/cloud/answer/13463073). Until Google has checked the brand, its page doesn't show the app's name or logo. That check needs a domain of our own too.

## Who someone is

A learner stays the centre of everything. An account is a way back to a learner, and nothing else.

The cookie from [guest progress](guest-progress.md#who-the-guest-is) already says which learner a browser belongs to. Signing in gives the browser that same cookie, for the learner of the account. So saving progress works the same for guests and accounts.

Four things change:

- **The cookie gets a stamp**, and the learner has the same one. When a guest signs in for the first time, the stamp changes. Anyone who had the old cookie or guest key is then out.
- **The cookie's path becomes `/api`**, because the account endpoints need it too. The course must stay the same for everyone in shared caches, so only the progress and account endpoints read or renew the cookie.
- **A guest key that has ended stays known as ended**, also when its learner is deleted. A late request with it gets a 401. Without that, it would make a new, empty guest.
- **The browser says whose events it sends.** The API's progress comes with an id of the learner. The browser keeps that id with the progress and the outbox, and sends it with every batch. If the cookie belongs to someone else by then, the API saves nothing and answers with a 409.

## Signing in

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant G as Google
    B->>A: Send what is in the outbox
    B->>A: GET /api/account/google
    A-->>G: Redirect, with a state that only this browser can use
    G-->>A: Redirect back with a code
    A->>G: Exchange the code for who it is
    A-->>B: Cookie, and back to the page they were on
    B->>A: POST /api/account/guest (guest key)
    A-->>B: Already joined, or: ask the learner
```

| Case | Result |
| --- | --- |
| A guest with progress, and a new account | The account is attached to the guest's learner. Nothing moves |
| No progress, and an existing account | The browser gets the account's progress |
| A guest with progress, and an existing account | The app asks: "Add the progress from this browser to your account?" It could be someone else's, and adding can't be undone |
| They answer yes | The guest's history moves to the account, the totals are worked out again, and the guest is deleted |
| They answer no | The guest is deleted, and the browser shows the account's progress |
| They close the page before answering | The browser still has the guest key, so it asks the next time. It sends no events until then |
| The answer to joining gets lost | The browser sends the key again. The API sees that this guest has already joined this account, or was left out, and changes nothing |
| They cancel at Google, or it fails | They're still a guest, with a message |
| The outbox can't be sent | There's no connection, so signing in can't work either. The button says so |

**Signing out** sends the outbox first. Then the API removes the cookie, and only when that has worked does the browser delete what it saved. The next person starts as a new guest. Without a connection nobody can sign out, because only the API can remove the cookie, and the app says so. If there is a connection but some events can't be sent, the app says what would be lost and lets the learner choose.

**Deleting the account** deletes the learner with everything saved for them, after a confirmation. The 12-month clean-up is only for guests.

## Several tabs

All tabs share the cookie, so signing in or out in one of them changes the learner for all. Each tab notices by the learner's id, in storage or in an answer from the API. Then:

- **It takes over the new learner's progress whole.** A higher revision only means newer for the same learner, so it isn't compared.
- **It ignores answers that still arrive for the learner before.**
- **Events stay with the learner they were made for.** What another tab adds as a guest while Google is open is refused with a 409, and waits in the outbox. If the learner joins, those events are sent to the account. If not, they're deleted together with the guest.

The browser keeps the guest key until the question about joining is settled.

## Several devices

A phone that was offline can send yesterday's answers after today's from the laptop. Their order matters. A mistake after a right answer leaves a word weaker than the other way round. The first time a lesson is finished earns more XP than the next, and it also completes the lessons before it. Hearts grow back with time.

So the API compares the oldest new event with the newest one it already has:

- **It's newer:** apply it to the totals, as now. This is nearly always the case.
- **It's older:** work everything out again. Start from the import, if there is one, and apply the whole history by time. Events with the same time keep the order in which they were saved.

A learner's history has positions, which say in which order events were saved. When a guest joins, their events get new positions after the last one of the account, in the order they had. So at the same time, the account's events come first, and working everything out again always gives the same result.

Everything means the strength of words, hearts, finished lessons and XP. The XP saved with each lesson is worked out again too, not added up, because an older first time can turn up. Each lesson uses the course version that was saved with it.

Working everything out again is simpler than correcting one word at a time, and it's the same code that joins a guest to an account. It happens while the learner is locked, like any other change. The first step measures how long it takes for a long history.

Settings go by time as well: the newest change wins, also when an older one arrives later.

Joining can lower the XP a little: a lesson that was finished for the first time on both sides counts as a first time only once.

An import only has totals, so nobody can say what happened before it in which order. When one side has an import and the other has events from before it, those events count for lessons and XP. They don't change hearts, and they only change a word that the import doesn't have. So an old mistake can't undo what the import knows.

If both sides have an import, there's no history behind them to work out again. Their lessons and XP are added up, each word keeps the memory that is due later, and the lower number of hearts counts.

The app asks for the progress when it opens. With several devices it also asks when a tab is shown again after five minutes or more.

## Tables

| Table | Change |
| --- | --- |
| `sign_ins` | New: learner, provider, the provider's id for the person, email address, when. The provider and its id are unique together |
| `ended_guest_keys` | New: the hash of the key, the account's learner it joined if it did, when. It stays when the guest or the account is deleted, and then says nothing about anyone |
| `learners` | The stamp, and the id that the browser sees. The hash of the guest key can be empty |

We recognise a person by Google's id, never by their email address, because an address can change hands. The address is only there to show who is signed in. We keep nothing else from Google, and no tokens.

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/account` | The email address, or 204 for a guest |
| `GET /api/account/google` | Goes to Google. The page to come back to must be a path on this site |
| `GET /api/account/google/callback` | Signs in and goes back to that page |
| `POST /api/account/guest` | Takes the guest key, and the learner's answer if there is one. Says that the guest has joined, that it was left out, or that the app has to ask. Safe to repeat |
| `POST /api/account/sign-out` | Removes the cookie |
| `GET /api/progress`, `POST /api/progress/*` | As now, with the learner's id. A 409 when the events are someone else's |
| `DELETE /api/account` | Deletes everything |

## Considered instead

- **ASP.NET Core Identity.** [Decision 11](../adr/0011-guest-first.md) names it. It's built around passwords, and brings about seven tables. We need two small ones, plus the Google package and the cookie we already have.
- **Applying events in the order they arrive, also with several devices.** No extra work, but an old mistake that arrives late would undo what the learner has shown since.
- **Joining the guest to the account without asking.** One step less, but on a shared computer it mixes two people's progress for good.

## To decide

1. **Leave out ASP.NET Core Identity?** Proposed: yes, with a new decision record that replaces that part of decision 11.
2. **Get a domain?** It's needed for email, and for the app's name on Google's page. Proposed: yes, but Google sign-in doesn't have to wait for it.
3. **A code instead of a link in the email?** On a phone, a link often opens inside the mail app, so the learner would be signed in there and not in their browser. A six-digit code goes into the page they already have open. Proposed: a code.

## Steps, one pull request each

1. Work the totals out again when an event arrives late. Tests: events with different times give the same progress in whatever order they arrive, events with the same time keep their saved order, and a late first time moves the higher XP to its day.
2. Sign in with Google, the cookie's stamp, and signing out, in the API. Tests: a new account, an existing one, a cancelled sign-in, an ended guest key, events for another learner, and a course response that stays the same for everyone. It needs a client id and secret from Google, kept in Vercel's settings, that allow the live site, the test site and a local one.
3. Join a guest to an account that already exists. Tests: an answer that got lost, events of both sides with the same time, and events from before the other side's import.
4. The website: a button in the settings, an offer after a few lessons, the question about joining, and signing out. Tests: another tab that goes on as a guest during the sign-in, and signing out without a connection.
5. Deleting the account, and a page that says what we save.
6. Email, when there's a domain.
