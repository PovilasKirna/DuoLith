# 24. Claude works on the course with a key, and can't release

Accepted, 1 January 2027

## Context

Claude writes lists for the course, and someone pastes them into the admin panel by hand. It could put them in itself, through an MCP server, which is how Claude uses other programs. But the panel asks for a passkey or a second step every 12 hours, and a program has neither.

## Decision

- Claude gets one address of its own in our API, `POST /api/mcp`. It opens with a key and with nothing else, and the key opens nothing else.
- An admin makes the key in the panel, and it works in their name. We keep only its SHA-256.
- It ends after 90 days, or at once when an admin ends it, when its owner gets another role, or when they're signed out everywhere.
- Claude can write drafts. It can't say that a line is right, release, spend credits, or see people.

The details are in the [design](../design/claude-in-the-panel.md).

## Considered instead

- **OAuth.** Claude would send the admin to our sign-in page, and nobody would copy a key. But we'd have to run an authorisation server, with its own pages and tables, for one or two people.
- **The session of an admin.** A program would hold something that can do everything they can, for 12 hours at a time.
- **A key as an environment variable.** Ending it would take a deployment, and the history couldn't say whose it was.
- **Files in git.** The database is the [source of the course](0022-the-panel-is-the-source.md) now.
- **Let Claude do all that an admin can.** It writes the lines, so it can't be the one who checks them. And a release reaches every learner at once.

## Consequences

- Someone who finds the key can write drafts until it ends. Learners see none of them.
- Every 90 days the owner makes a new key and puts it into Claude.
- There's one more way into the API to look after. Each new tool needs the question whether Claude should have it.
