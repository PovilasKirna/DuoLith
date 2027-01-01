# 24. Gandrius moves to gandrius.lt

Accepted, 1 January 2027. Replaces the address in [decision 16](0016-ways-to-sign-in.md). The ways to sign in stay.

## Context

The app lived at `gandrius.povilaskirna.com`, and its emails came from that domain too. A name of its own is easier to say and remember. But passkeys, cookies and a guest's progress belong to an address, so every week of waiting makes a move cost more.

## Decision

The app lives at `gandrius.lt`, and `www.gandrius.lt` leads there. Emails come from `labas@gandrius.lt`.

Pages at the old address lead to the same page at the new one. Everything else there keeps answering:

- `/api/`, because mail services switch off an email with a POST, and [the standard for that](https://www.rfc-editor.org/rfc/rfc8058) forbids a redirect. A lesson that was open during the move can also still send its answers.
- `/assets/`, `/recordings/` and `/voice/`, for that same open lesson. The content policy refuses files from another address.
- `/email/`, because emails that were sent long ago show these pictures.

The redirect is temporary at first, because browsers remember a permanent one. It becomes permanent once the new address has proved itself.

## Considered instead

- **Keeping both addresses open.** A learner would have two sets of cookies and passkeys, and search engines would see every page twice.
- **Handing a guest's progress over to the new address.** The guest key would have to travel in a link, and whoever has the key has the progress. That's a lot of care for a site that is four days old.
- **A notice at the old address first,** asking guests to sign in. It would delay the move for the few who are there.

## Consequences

- Everyone signs in again. Google and an emailed code open the same account as before.
- Every passkey has to be added again. An admin whose only key is a passkey has to add an authenticator app before the move, because [new keys need an old one](../design/admin.md#keeping-it-safe).
- Guests start again. What they did stays in the database, where nobody can reach it.
- `povilaskirna.com` has to stay ours, and attached to the project at Vercel, for as long as old links and emails matter.
