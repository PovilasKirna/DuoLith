# 6. REST, with a client generated from OpenAPI

Accepted, 29 December 2026

## Context

The site and the API are written in different languages, so the compiler can't see when they stop matching.

## Decision

REST. Building the API writes `api/openapi.json`, and `npm run api-client` makes the TypeScript types from it. Both files are committed.

## Consequences

- A pull request fails when a generated file is out of date, or when the site no longer fits the API.
- Changing an endpoint takes two extra commands.
