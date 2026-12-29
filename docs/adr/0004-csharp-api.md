# 4. C# and ASP.NET Core for the API

Accepted, 29 December 2026

## Context

This is a portfolio project, and the backend should show the stack its author works with or wants to work with.

## Decision

ASP.NET Core with EF Core.

## Considered instead

- Hono in TypeScript, our first choice. One language for everything is simpler, but it wouldn't show C#.

## Consequences

- Types can't be shared directly between the site and the API. [0006](0006-generated-api-client.md) solves that.
- The API needs a container on Vercel. See [0008](0008-one-vercel-project.md).
