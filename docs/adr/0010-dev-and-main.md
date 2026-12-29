# 10. Vercel deploys only `dev` and `main`

Accepted, 29 December 2026

## Context

Every deployed branch gets its own database branch. One for each pull request used up all 10 of the free plan, and then nothing could be deployed.

## Decision

`main` is the release and `dev` the test site. Pull requests go to `dev` and are checked by GitHub Actions. Merging `dev` into `main` is a release.

## Considered instead

- A preview for each pull request.

## Consequences

- There is one test site and one test database.
- A pull request can't be tried on Vercel before it's merged into `dev`. The browser tests run the built site with the real API instead.
