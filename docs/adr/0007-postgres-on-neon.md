# 7. Postgres on Neon

Accepted, 29 December 2026

## Context

The app needs a relational database that costs nothing while the project is free.

## Decision

Postgres, hosted by Neon, used through EF Core.

## Consequences

- It's standard Postgres, so it can move to another host.
- The free plan allows 10 database branches. See [0010](0010-dev-and-main.md).
- The database sleeps when nobody uses it, so the first request after a quiet period is slower.
