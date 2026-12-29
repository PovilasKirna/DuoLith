# 2. React single-page app with Vite

Accepted, 29 December 2026

## Context

A lesson runs in the browser: it plays sound, checks answers at once and animates. Almost no page is useful before someone has started.

## Decision

React in strict TypeScript, built with Vite, with TanStack Router. No server rendering.

## Considered instead

- A framework with server rendering. It adds little when lessons run in the browser.

## Consequences

- The site is static files, which are cheap and quick to serve.
- Search engines see little text. A public page about the project would need its own solution.
