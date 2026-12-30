# 1. Record decisions, one file each

Accepted, 29 December 2026

## Context

Decisions were rows in one table. There was no room for what we turned down, and changing a row lost the old reason.

## Decision

Each decision that is hard to undo, or that a new developer would question, gets a short file here. An accepted record isn't rewritten: a new one replaces it, and the old one gets the status "Replaced by" with a link.

## Considered instead

- One table that is edited in place, which is what we had.

## Consequences

- A pull request that changes a decision adds a record.
- Small choices stay in the code or the pull request.
