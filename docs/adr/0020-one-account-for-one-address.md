# 20. Google and a code open the same account

Accepted, 30 December 2026. Changes how [decision 16](0016-ways-to-sign-in.md) recognises people.

## Context

Someone signed in with Google, and later with a code to the same address. The app asked if they were new here, and wanted them to go back to Google. We recognised people only by Google's id or by the address that got a code, because an address can change hands. But whoever gets a code has just shown that the address is theirs.

## Decision

If Google and a code show the same address, they open the same account, without asking, and the settings list both. It only counts if Google is sure that the address still belongs to the person: it ends in `gmail.com`, or Google says which company or school runs the account. The second step is asked before anything changes, and the owner gets an email when Google is added.

The details are in the [design](../design/sign-in.md#tables).

## Considered instead

- **Adding the other way in the settings only,** as before. It's safest, but people don't know that they have to.
- **Any address that Google calls verified.** Google may have checked it years ago, and someone else can have it by now.
- **Joining two accounts that exist already.** Two histories would have to become one, which can't be undone.

## Consequences

- Whoever gets the mailbox of someone else gets their account too, unless it has two steps. For accounts with an emailed code that was so before.
- Someone whose Google account has any other address still has to add their email in the settings.
