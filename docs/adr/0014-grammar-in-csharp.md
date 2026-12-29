# 14. The grammar rules move to C#

Accepted, 29 December 2026

## Context

The rules started as JavaScript in `rules/lt.js`. The API has to refuse a line with a wrong ending, so it needs them too, and two copies would drift apart.

## Decision

Move the rules to the Domain project, then delete the JavaScript.

## Considered instead

- Running the JavaScript from the API.

## Consequences

- Both versions are compared with every Lithuanian word in UniMorph, and the C# one has to do at least as well.
- The JavaScript still builds the course file in the site. Until that is gone both exist, and a change to one needs the same change in the other.
