# 26. Long work is done in runs that start each other

Accepted, 2 January 2027

## Context

Making [many recordings](../design/making-many-recordings.md) takes longer than anyone wants to keep a page open. The container sleeps about [half a minute after its last request](0008-one-vercel-project.md), so it can't go on by itself after it has answered.

## Decision

Long work is cut into runs. A run is a request that answers straight away that it has begun, works for a minute or so with the request still open, and then starts the next run with a request to our own site. What is done and what is left is in Postgres, never in the memory of a server.

Four things come with it:

- **A run stays well under five minutes.** That's where Vercel ends a request.
- **The address is the one that Vercel gives the deployment,** never the one in the request that came in, because `CRON_SECRET` is sent there. On the test site that's `VERCEL_BRANCH_URL`.
- **On the test site, a run passes on Vercel's own token.** It arrives with each request in `x-vercel-oidc-token` and goes out in `x-vercel-trusted-oidc-idp-token`. That gets it past the sign-in, without a secret of our own.
- **A redirect counts as a failure.** It would lead to the sign-in, and look as if the next run had begun.

## What the trial showed

On the test site, with pretend work, on 2 January 2027:

| Question | Result |
| --- | --- |
| Does a run go on after the request that started it has ended? | Yes |
| Does a chain last? | Six runs of three and a half minutes, one after the other, without a warning |
| Does it survive a deployment? | Yes. One run finished on the old version, and the next began on the new one |
| How long may a request stay open? | 300 seconds. Then it's cut off, and the next run never begins. Five seconds later the whole container had to stop |

It didn't try the live site, which has no sign-in and another address. The first real list there is a short one.

## Considered instead

- **An address inside the deployment,** from a binding in `vercel.json`. Vercel refuses a binding from a service to itself, and the whole deployment fails.
- **A key that opens the test site** ([Protection Bypass for Automation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)). One more secret to look after, when the token does the same.
- The design lists [more](../design/making-many-recordings.md#considered-instead), such as Vercel's queue and a container that's always on.

## Consequences

- No new service and no new place for the code. It's the same API, and one more endpoint.
- A chain can break, so something has to look for work that was left behind. For recordings that's the hourly schedule.
- A run that takes too long doesn't only lose its own work. The container stops, with every other request in it.
