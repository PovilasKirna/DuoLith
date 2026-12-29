# 9. A started lesson survives a dropped connection

Accepted, 29 December 2026

## Context

People learn on trains and in lifts. Losing a half-finished lesson is annoying, but full offline use needs a service worker, downloads and careful syncing.

## Decision

Starting a lesson needs a connection. From then on, everything it needs is in the browser.

## Considered instead

- Lessons that work fully offline.

## Consequences

- The browser downloads a whole lesson first, with its accepted answers and clips.
- Answers are kept on the device until the API has them. Each has its own id, so sending it twice counts once.
