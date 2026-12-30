# 11. Guest first, then Google or an emailed link

Accepted, 29 December 2026. [Decision 16](0016-ways-to-sign-in.md) changes the ways to sign in.

## Context

Asking for an account before the first lesson puts people off, and passwords are a risk to store.

## Decision

Anyone can start as a guest, and save their progress later with Google or an emailed link. ASP.NET Core Identity keeps the session in a cookie.

## Considered instead

- Better Auth. It's a TypeScript library, and the API is in C#.
- Passwords.

## Consequences

- Progress belongs to a guest first, and has to move to an account later.
- Emailed links need an email service, which isn't chosen yet.
