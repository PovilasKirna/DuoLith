# 16. Google, an emailed code or a passkey, on ASP.NET Core Identity

Accepted, 30 December 2026. Replaces the ways to sign in of [decision 11](0011-guest-first.md). Guest first stays.

## Context

Google sign-in alone needs little code. Emailed codes, passkeys and two-step sign-in need much more, and mistakes in it are dangerous.

## Decision

People sign in with Google, with a six-digit code sent by email, or with a passkey. After the first sign-in the app offers a passkey and two-step sign-in with an authenticator app. Both can be skipped.

ASP.NET Core Identity does the passkeys, the two steps and the recovery codes, without passwords and roles. Resend sends the emails.

The app lives at `gandrius.povilaskirna.com`. Passkeys belong to an address, and emails need a sender on a domain of our own.

## Considered instead

- Our own small tables. Enough for Google alone, but not for passkeys and two steps.
- Clerk and Auth0. They keep the accounts on their side, and this project should show how it's done.
- Better Auth. It's a TypeScript library, and the API is in C#.
- An emailed link. On a phone it often opens inside the mail app, so the learner would be signed in there and not in their browser.
- Apple. Maybe later.

## Consequences

- Identity brings five tables, more than Google alone would need.
- Moving to another address would end every passkey.
- Someone with two-step sign-in who loses the authenticator, the recovery codes and every passkey can't get back in.
