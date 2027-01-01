# Signing in

Built, 30 December 2026. Step 5 of the [plan](../plan.md). [Decision 16](../adr/0016-ways-to-sign-in.md) has the ways to sign in and why.

## Why

A guest's progress belongs to one browser. A new phone, or a browser whose data was cleared, starts from nothing. With an account the learner gets everything back, and can use several devices.

**This does:** sign in with Google, an emailed code or a passkey, keep what the guest did, use several devices, sign out, and delete the account.

**This doesn't:** passwords, Apple, profiles, friends, or live updates between two open devices.

## Who someone is

A learner stays the centre of everything. An account is a way back to a learner. It's a user of ASP.NET Core Identity that points to one learner. Guests have no user.

The cookie from [guest progress](guest-progress.md#who-the-guest-is) already says which learner a browser belongs to. Signing in gives the browser that same cookie, for the learner of the account, once Identity says that the sign-in is complete. Identity's own cookies only last from the first step to the second. So saving progress works the same for guests and accounts.

Four things change:

- **The cookie gets a stamp**, and the learner has the same one. A cookie with another stamp is worth nothing. The stamp changes when a guest signs in for the first time, when two-step sign-in is switched on or off, when a passkey is removed, and when the account is deleted. The browser that did it gets a new cookie, and all others have to sign in again.
- **The account endpoints read the cookie too.** The course must stay the same for everyone in shared caches, so no other endpoint reads or renews it.
- **A guest key that has ended stays known as ended**, also when its learner was deleted or erased. A late request with it gets a 401, or a 410 when the guest was erased or left out of an account, so that the browser doesn't send the rest for someone new. Without that, it would make a new, empty guest. While someone is signed in, a guest key gets a 409 and doesn't sign them out.
- **The browser says whose events it sends.** The API's progress comes with the learner's id. The browser keeps that id with the progress and the outbox, and sends it with every batch. If the cookie belongs to someone else by then, the API saves nothing and answers with a 409. Every event in the outbox has the id of the learner whose progress was on the screen, because two tabs can show two learners for a moment. Before each request, the browser sorts them: this learner's are sent, a guest's wait for the question or go along, and those of someone who has signed out are forgotten.

## The ways to sign in

**Google.** The app only asks who the person is and their email address, so [Google doesn't have to review it](https://support.google.com/cloud/answer/13463073). Until Google has checked the brand, its page doesn't show the app's name or logo. For that check it wants to see our privacy page.

**A code by email.** Six digits, from `labas@gandrius.lt`:

- It works for 10 minutes, once, and only in the browser that asked for it. After 5 wrong tries it's over.
- A new code ends the one before. An address gets at most one a minute and 10 a day, and a visitor 30 a day. All of them are counted in Postgres, because the container often restarts.
- The browser that asked gets a long random secret in a cookie. The database keeps a hash of the code that is made with this secret, and a hash of the secret itself. There are only a million codes, so a plain hash would be easy to undo.
- The answer is the same whether or not an address has an account.
- The page lets the phone fill in the code: `autocomplete="one-time-code"` and `inputmode="numeric"`.

The email is a React Email template. A command turns it into HTML that is committed, and the API fills in the code.

**A passkey.** It's added by someone who is signed in, and there can be up to 20. The phone or computer always checks the face, finger or PIN. A passkey belongs to an address, so the live site, the test site and a local one each have their own. On the page "Signing in", it has the name of the browser that made it.

Signing in with one starts with a question that is different each time, and the device signs it. Until the answer comes, the question is in an encrypted cookie, for 10 minutes at most. So the page can ask before it knows who someone is, and unanswered questions leave nothing in the database. A question that was answered is noted there until the 10 minutes are over, so that nobody can use the same cookie and answer again.

**Two steps.** An authenticator app gives a second code, which is asked after Google and after an emailed code. A passkey already is something you have plus something you are or know, so Identity skips the second step after it. Each code from the app works once. Switching it on shows 10 recovery codes, once. After 5 wrong codes, the second step is locked for an hour, and only a passkey helps. The page says first that whoever loses the app, the recovery codes and every passkey can't get back in. The QR code is made in the browser.

Who the first step has shown someone to be is in an encrypted cookie, for 10 minutes at most. Until the second step is done, nothing about the account changes, and a guest stays a guest. The secret of the app and the recovery codes are encrypted with the same keys as the cookies, so a copy of the database doesn't have them. If the certificate for those keys is ever lost, whoever uses two steps needs a passkey to get in.

After the first sign-in, one page offers a passkey or a second step, or "Not now". A browser that can't use passkeys only offers the second step. It comes after the question about joining, and once for each account. Google and the emailed code always lead to `/signed-in`. It asks for the second step if there is one, and goes straight on when there is nothing to offer. Everything stays available in the settings, on a page of its own called "Signing in" (`/settings/sign-in`). Changing any of it needs a sign-in from the last 10 minutes, and so does deleting the account.

## Emails about the account

People get an email when a passkey or another way to sign in was added, two-step sign-in was switched off, a recovery code was used, or the account was deleted. It says when and from which browser, and what to do if it wasn't them. These emails can't be switched off. The one about a deleted account goes out once the deletion is saved.

They go to the address that gets the codes and to the one from Google. If an account has both, both get it, so nobody can hide a warning by adding an address of their own. We save the address from Google only if Google says it's verified, and take over a new one at each sign-in. It also finds the same account when someone signs in with a code, see [below](#tables).

Reminders to practise have [a design of their own](reminders.md). They're off until someone switches them on in the settings.

## Signing in with Google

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
    Note over B,A: The second step comes first, if it's switched on
    B->>A: POST /api/account/guest (guest key)
    A-->>B: Already joined, or: ask the learner
```

From `POST /api/account/guest` on, it's the same for every way to sign in:

| Case | Result |
| --- | --- |
| A guest with progress, and a new account | The account is attached to the guest's learner. Nothing moves |
| No progress, and an existing account | The browser gets the account's progress, without a question. The answers of the first visit aren't progress |
| A guest with progress, and an existing account | The app asks: "Add the progress from this browser to your account?" It could be someone else's, and adding can't be undone |
| The guest's progress couldn't be sent before they signed in | The browser says that it still has some, so the app asks as well. Totals from before there were events go along with the yes, and the guest gets them before they join |
| They answer yes | The guest's history is copied to the account, the totals are worked out again, and the guest is marked as deleted. The account keeps its own settings |
| They answer no | The guest is marked as deleted, and the browser shows the account’s progress. It forgets the guest, even when the API never heard the no |
| They choose "Not now", or close the page before answering | The browser still has the guest key, so it asks the next time. It shows the account's progress and saves to it, and what the guest hadn't sent waits. If the sign-in ends before there's an answer, the guest is back |
| The answer to joining gets lost | The browser sends the key again. The API sees that this guest has already joined this account, or was left out, and changes nothing |
| They cancel at Google, or it fails | They're still a guest, with a message |
| The outbox can't be sent | There's no connection, so signing in can't work either. The button says so |

### Signing out and deleting

**Signing out** sends the outbox first. Then the API removes the cookie, and only when that has worked does the browser delete what it saved. The next person starts as a new guest. It does this under the lock that sending uses, so no other tab has a request on the way whose answer could bring the cookie back. Signing in doesn't use that lock, so both requests also say whose account was on the screen. If someone else has signed in since, the API answers with a 409 and nothing happens to them. Without a connection nobody can sign out, because only the API can remove the cookie, and the app says so. If there is a connection but some events can't be sent, the app says what would be lost and lets the learner choose.

**Deleting the account** only marks the learner as deleted, after a confirmation. The learner gets a new stamp, so every device is signed out. Everything stays in the database, the ways to sign in too, and signing in again in one of those ways brings the account back. The app says so before the confirmation. Only guests are marked after 12 months without a visit.

**Erasing for good** is only for people who ask us for it. The law in the EU gives them that right, and a mark isn't enough for it. We do it with a command, never the app by itself. It takes the learner's id. Another command finds the ids that belong to an address, because an address can change hands. It removes the learner, the guests who joined them, their history and totals, and their ways to sign in. Of a guest key only the hash stays, as ended, so that a browser that still has the progress can't bring the person back. The page about what we save says how to ask.

## Several tabs

All tabs share the cookie, so signing in or out in one of them changes the learner for all. Each tab notices by the learner's id, in storage or in an answer from the API. Then:

- **It takes over the new learner's progress whole.** A higher revision only means newer for the same learner, so it isn't compared.
- **It ignores answers that still arrive for the learner before.**
- **It asks again after a while.** When a tab comes back into view after five minutes or more, it asks the API for the progress, so what another device did shows up.
- **Events stay with the learner they were made for.** What another tab adds as a guest while Google is open is refused with a 409, and waits in the browser. If the learner joins, those events are sent to the account. If not, the browser drops them, as the learner chose.

The browser keeps the guest key until the question about joining is settled.

## Several devices

A phone that was offline can send yesterday's answers after today's from the laptop. Their order matters. A mistake after a right answer leaves a word weaker than the other way round. The first time a lesson is finished earns more XP than the next, and it also completes the lessons before it. Hearts grow back with time.

So the API compares the oldest new event with the newest one it already has:

- **It's newer:** apply it to the totals, as now. This is nearly always the case.
- **It's older:** work everything out again. Start from the import, if there is one, and apply the whole history by time. The import is stored as the browser sent it, so it's corrected in the same way as when it arrived, with the time it arrived. Events with the same time keep the order in which they were saved.

A learner's history has positions, which say in which order events were saved. When a guest joins, their events get new positions after the last one of the account, in the order they had. So at the same time, the account's events come first, and working everything out again always gives the same result.

Everything means the strength of words, hearts, finished lessons and XP. The XP saved with each lesson is worked out again too, not added up, because an older first time can turn up. Each lesson uses the course version that was saved with it.

Working everything out again is simpler than correcting one word at a time, and it's the same code that joins a guest to an account. It happens while the learner is locked, like any other change. The first step measures how long it takes for a long history.

Settings go by time as well: the newest change wins, also when an older one arrives later. But a guest who joins doesn't bring any along. Otherwise the first questions on a new phone would replace what the learner has chosen.

Joining can lower the XP a little: a lesson that was finished for the first time on both sides counts as a first time only once.

An import only has totals, so nobody can say what happened before it in which order. When one side has an import and the other has events from before it, those events count for lessons and XP. They don't change hearts, and they only change a word that the import doesn't have. So an old mistake can't undo what the import knows. This is only for events from another browser. What a browser sends after its own import is always newer, even if it had no connection and the import arrived last. So a copied event says which guest it came from. What that browser still had to send when the guest joined counts as the account's own. That can only leave one word a little stronger, and only for a guest with an import.

If both sides have an import, there's no history behind them to work out again. Their lessons and XP are added up, each word keeps the memory that is due later, and the lower number of hearts counts, once the older ones have grown back. The account keeps both imports, each with the time it arrived, and working everything out again starts from the two together. So the table of imports allows several for each learner.

The app asks for the progress when it opens. With several devices it also asks when a tab is shown again after five minutes or more.

## Tables

| Table | Change |
| --- | --- |
| Identity's five, for schema version 3 | New: users, logins, passkeys, tokens for the second step, and claims, which stay empty. A user has the learner it points to, the address from Google, and when the offer after the first sign-in was answered. A login is Google's id for the person, or an email address that got a code |
| `email_codes` | New: hashes of the address, the code, the browser's secret and where the request came from, wrong tries, when it was made and when it ended. The API removes rows that are older than a day, every hour while it runs. It sleeps when nobody uses it, so a row can stay until the next visit |
| `used_passkey_questions` | New: a hash of each answered question about a passkey and each used code from an app, and when that was. It keeps its first name, because the API before a release still uses it. The next one removes those from more than 10 minutes ago |
| `imports` | Several for each learner: their own, and those of guests who joined |
| `answers`, `placement_answers`, `finished_lessons`, `imports` | The guest that a row was copied from. The [insights](guest-progress.md) count the copies and not the guest's own rows, so a person counts once |
| `ended_guest_keys` | New: the hash of the key, the account's learner it joined if it did, when. It stays after erasing, and then says nothing about anyone |
| `learners` | The stamp. The hash of the guest key can be empty. For a guest who joined, the account's learner |

We recognise a person by Google's id, or by the address that got a code. If neither has an account yet, the address decides ([decision 20](../adr/0020-one-account-for-one-address.md)):

- **A code, after Google.** It opens the account whose address from Google is the same, and email becomes a way to sign in to it, unless the account has another address for codes. If two accounts have that address, it opens neither.
- **Google, after a code.** Google is added to the account that gets codes at the same address, and the owner gets the email about a new way to sign in. If that account already has another Google account, nothing is added.
- **Only if Google is sure of the address.** That's an address at `gmail.com`, or one from the company or school that runs the Google account (`hd`). [Google says so itself](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Any other address was only checked once, and can belong to someone else by now.
- **The second step comes first.** Until then, nothing changes.

If a code is right and there's no account, the app says so before it makes one. While signed in, people can add the other way in the settings, but only one that has no account of its own. Two accounts that exist already stay two, because two learners would have to become one. An account has at most one Google account and one address that gets codes. From Google we keep only the id, the address and whether Google is sure of it, and no tokens.

The keys that protect the cookies are in Postgres. From now on they're encrypted with a certificate from Vercel's settings, so a copy of the database isn't enough to sign in as someone. From the first deployment with the certificate, keys that aren't encrypted no longer count, even if a container of the deployment before still makes one. Cookies from before then stop working, and the guest key brings those guests back. Online, signing in is off until the certificate is there.

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/account` | Who someone is. The app asks while it loads, and every page shares the answer (`AccountProvider`). The ways this account can sign in, with the address of each if there is one. Also whether it has two steps, and whether the second one is missing in this browser |
| `GET /api/account/google` | Goes to Google. The page to come back to must be a path on this site |
| `GET /api/account/google/callback` | Signs in and goes back to that page. If it didn't work, `sign-in=` and the reason are added to the address: `cancelled` or `failed`, and when adding Google `cancelled`, `not-added`, `taken`, `has-another` or `too-long-ago` |
| `POST /api/account/code`, `POST /api/account/code/check` | Sends a code, and signs in with it |
| `GET /api/account/google?addTo=`, `POST /api/account/code/add` | Adds Google, or the address that got a code, to the account of whoever is signed in |
| `POST /api/account/second-step` | Finishes signing in with a code from the authenticator app, or a recovery code |
| `POST /api/account/passkeys/question`, `POST /api/account/passkeys/sign-in` | Asks for a passkey, and signs in with the answer |
| `GET /api/account/passkeys`, `POST /api/account/passkeys/new`, `POST /api/account/passkeys`, `DELETE /api/account/passkeys/{id}` | Lists them, asks for a new one, adds it and removes one |
| `POST /api/account/offer` | Notes that someone has answered the offer. `GET /api/account` says whether it's due |
| `POST /api/account/two-step/new`, `POST /api/account/two-step`, `DELETE /api/account/two-step` | Makes a secret for an app, switches the second step on with a code from it, and off |
| `POST /api/account/guest` | Takes the guest key, and the learner's answer if there is one. Says that the guest has joined, that it was left out, that the app has to ask, or that nobody has signed in. Safe to repeat |
| `POST /api/account/sign-out` | Removes the cookie. Other devices stay signed in |
| `GET /api/progress`, `POST /api/progress/*` | As now, with the learner's id. A 409 when the events are someone else's |
| `DELETE /api/account` | Marks the account as deleted, and ends the cookies of all devices |

The API refuses changes that a page of another address asks for. That protects signing out and deleting as well, because browsers count every address under one domain as the same site.

## Considered instead

- **Joining accounts whenever their addresses match,** also when Google only checked the address once. Whoever gets an old address of someone else would get their account too.
- **Applying events in the order they arrive, also with several devices.** No extra work, but an old mistake that arrives late would undo what the learner has shown since.
- **Joining the guest to the account without asking.** One step less, but on a shared computer it mixes two people's progress for good.

## Steps, one pull request each

1. The cookie's new name and path, and refusing changes from other addresses.
2. Work the totals out again when an event arrives late. Tests: events with different times give the same progress in whatever order they arrive, events with the same time keep their saved order, and a late first time moves the higher XP to its day.
3. In the API, five pull requests:
   - The cookie's stamp, and whose events the browser sends. Tests: a new stamp, and events for another learner.
   - Identity's tables, and which learner someone gets who signs in. Tests: a new account, an existing one, both at the same time, and an ended guest key.
   - Google, signing out and deleting the account. Tests: a cancelled sign-in, and a course response that stays the same for everyone. It needs a client id and secret from Google in Vercel's settings.
     Also that a deleted account comes back with the next sign-in.
   - The command that erases someone for good. Test: it leaves nothing but the ended key.
   - Encrypting the keys that protect the cookies. It needs a certificate in Vercel's settings, and comes before the first account.
4. Join a guest to an account that already exists. Tests: an answer that got lost, events of both sides with the same time, and events from before the other side's import.
5. The website: signing in and out, an offer after a few lessons, the question about joining, deleting the account, and a page that says what we save, the address from Google too. A browser whose guest key has ended, and that isn't signed in, removes what it still has instead of trying to send it again: the person was erased, or has an account and can sign in. Tests: another tab that goes on as a guest during the sign-in, signing out without a connection, and an erased guest whose browser has unsent answers.
6. The emailed code, and the emails about the account. Tests: every limit above, and that the deletion email only goes out once the account is marked. It needs a key from Resend that can only send.
7. Passkeys, and the page after the first sign-in.
8. The second step.
