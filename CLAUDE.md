# Gandrius

A Duolingo-style app for learning Lithuanian: a React site in `web/`, a C# API in `api/`, and the course in `course/`. It's for anyone learning the language, not only children, and a portfolio project, so the code should be good to read.

- `README.md`: the folders, every command, and how the parts fit together.
- `docs/plan.md`: what we're building, in what order.
- `docs/learning.md`: how Gandrius teaches: the four kinds of steps, how hard each level can be (A1 to B2), what comes back when, and the rules for new lines. **Read it before you change the course, the exercises or the path.**
- `docs/adr/`: why things are the way they are. Read the ones that touch your change.
- `docs/design/`: designs for larger features.
- `docs/design/canvas/`: a copy of the boards on the design canvas. Whoever changes a board also updates its copy, in the same pull request.
- `docs/design/brand.md`: the logo, the stork, colours, pictures and words, for everything outside the app too.
- `docs/design/guidelines.md`: how pages, buttons, dialogs and words look and behave. **Read it before you change anything people see.**

## Before writing code

- **Something that takes several pull requests** gets a design in `docs/design/` first: what happens when things go wrong, the tables, the endpoints, the steps, and the open questions. The owner agrees to it before any code.
- **A decision that is hard to undo, or that a new developer would question,** gets a record in `docs/adr/`. Use the template in its README, and add a row there. Don't rewrite an accepted record; replace it with a new one.

## Branches and pull requests

- Branch from `dev` and open a draft pull request into `dev`. Never push to `dev` or `main` directly.
- One change per pull request, small enough to read. Keep generated files and pure reformatting apart.
- Fill in the pull request template. Say what wasn't tested.
- Ask Copilot for a review. Fix what it finds, or answer why not, and resolve the thread. Merge into `dev` once the checks pass and nothing is open.
- Merging `dev` into `main` is a release. Do that only when the owner asks.

## Checks

`npm ci` sets up the git hooks: a commit formats and lints its files, a push runs the type check and the unit tests. Don't skip them with `--no-verify`.

```
npx biome ci .              # formatting and lint
npm run typecheck
npm run test:unit
npm run build && npm run test:e2e -- --project phone --project desktop --project course
npm run test:e2e -- --project accessibility-phone --project accessibility-desktop
cd api && dotnet test && dotnet format --verify-no-changes
```

- A bug fix comes with a test that fails without it.
- Tests of the website go in `test/web/`, in the same folder as the code has in `web/src/`. Never next to the code.
- Look at the page on a phone and a desktop size after a visual change.
- Never skip a test or switch off a rule to get a green check.

## Rules that are easy to break

- **Never change an `Id` in `course/`.** Progress and recordings are stored under it.
- **Never edit generated files:** `api/openapi.json`, `web/src/api/schema.ts`, `web/src/content/`, `api/src/Gandrius.Infrastructure/Email/Templates/`. The README says how to make them.
- **A migration only adds.** The previous version still runs on the same database during a deployment. Remove things in a later release.
- **No keys or connection strings** in the code, the repository or a pull request.
- **ElevenLabs credits cost money.** `node tools/voice.js <level> 0` shows the price without making anything. Ask before spending.

## Writing

Plain British English in the app, the code and the docs: short sentences and everyday words. No emojis anywhere, also not in pull requests, comments or messages to the owner. Comments say why, not what. A Lithuanian speaker has to check new Lithuanian lines and clips.
