# Decision records

Why things are the way they are, one decision per file. [0001](0001-record-decisions.md) says when to write one.

| Record | Decision |
| --- | --- |
| [0001](0001-record-decisions.md) | Record decisions, one file each |
| [0002](0002-react-single-page-app.md) | React single-page app with Vite |
| [0003](0003-tailwind-motion-radix.md) | Tailwind, Motion and Radix for the interface |
| [0004](0004-csharp-api.md) | C# and ASP.NET Core for the API |
| [0005](0005-clean-architecture.md) | Clean Architecture in the API |
| [0006](0006-generated-api-client.md) | REST, with a client generated from OpenAPI |
| [0007](0007-postgres-on-neon.md) | Postgres on Neon |
| [0008](0008-one-vercel-project.md) | One Vercel project for the site and the API |
| [0009](0009-lessons-survive-a-dropped-connection.md) | A started lesson survives a dropped connection |
| [0010](0010-dev-and-main.md) | Vercel deploys only `dev` and `main` |
| [0011](0011-guest-first.md) | Guest first, then Google or an emailed link |
| [0012](0012-course-in-postgres.md) | The course lives in Postgres, in numbered versions |
| [0013](0013-database-changes-during-the-build.md) | Database changes run while Vercel builds |
| [0014](0014-grammar-in-csharp.md) | The grammar rules move to C# |
| [0015](0015-vibration-without-a-package.md) | Vibration without a package |
| [0016](0016-ways-to-sign-in.md) | Google, an emailed code or a passkey, on ASP.NET Core Identity |
| [0017](0017-our-own-component-set.md) | Our own component set, as a shadcn registry |
| [0018](0018-licences.md) | Open code, lessons with credit, and a name of our own |
| [0019](0019-vercel-starts-the-emails.md) | Vercel starts the emails, every hour |
| [0020](0020-one-account-for-one-address.md) | Google and a code open the same account |
| [0021](0021-recordings-in-a-store.md) | The recordings live in a store, outside git |
| [0022](0022-the-panel-is-the-source.md) | The database is the source of the course, and git gets a copy |
| [0023](0023-finished-pages.md) | The build writes the public pages as finished HTML |
| [0024](0024-claude-has-a-key.md) | Claude works on the course with a key, and can't release |
| [0025](0025-a-domain-of-its-own.md) | Gandrius moves to gandrius.lt |
| [0026](0026-runs-that-start-each-other.md) | Long work is done in runs that start each other |

## Template

```markdown
# N. Title

Accepted, D Month YYYY

## Context

What makes this a question.

## Decision

What we do.

## Considered instead

- What we turned down, and why.

## Consequences

- What gets easier, and what it costs.
```
