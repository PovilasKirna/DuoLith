# 13. Database changes run while Vercel builds

Accepted, 29 December 2026

## Context

Tables and course have to be ready before the new version gets requests. The build already knows which database the deployment will use.

## Decision

The build applies the migrations, then imports and releases the course. If that fails, nothing is deployed.

## Consequences

- The previous version keeps running against the changed tables until the new one is ready. So a migration only adds, and a later release removes.
- Two deployments at once wait for each other.
