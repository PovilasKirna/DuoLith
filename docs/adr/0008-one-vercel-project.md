# 8. One Vercel project for the site and the API

Accepted, 29 December 2026

## Context

Sign-in cookies are simplest when the site and the API share one address.

## Decision

One Vercel project in Frankfurt, next to the database: the site as static files, and the API as a Docker container under `/api`.

## Considered instead

- Azure Container Apps for the API. It stays the way out if Vercel changes its containers.

## Consequences

- Vercel's containers are in beta.
- The container stops about half a minute after its last request. Starting it again took about 0.7 seconds when we measured it.
- Charging for the app would need a paid Vercel plan.
