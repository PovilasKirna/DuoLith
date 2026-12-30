# DuoLith

Gandrius is a Duolingo-style app for learning Lithuanian, led by a stork. It has seven levels: 85 topics, 265 lessons and 1,046 lines. The order of topics follows Lithuanian school practice books, but the app is for anyone learning the language.

Try it at [gandrius.povilaskirna.com](https://gandrius.povilaskirna.com).

The app sits on top of the content, and the content sits on top of the grammar rules:

| Folder | What it holds |
| --- | --- |
| `rules/` | Lithuanian grammar: noun, adjective and verb forms (`lt.js`), and the verbs and exceptions it needs (`lexicon.yaml`) |
| `course/` | The levels. One YAML file per topic, plus where each topic comes from (`sources.yaml`) |
| `voice/` | The spoken lines, one folder per speaker, with an index of which clip says what |
| `api/` | The C# API |
| `web/` | The website |
| `emails/` | The emails that the API sends, made with React Email |
| `app/` | The first version of the app, kept for its Studio. `course.js`, `voice.js` and `voice/` are generated and not in git |
| `tools/`, `test/` | Scripts that build and check everything |
| `docs/` | The [plan](docs/plan.md), the [decision records](docs/adr/README.md) (what we chose, and why), and designs in `design/`, written before the code of anything that takes several pull requests |

## Develop

Needs Node 22 or later.

```
npm ci
npm run dev          # builds the content, then starts the app with live reload
npm run content      # checks every line against the rules and dictionary, and packs the voices
npm run api          # the API with this folder's course; needs the .NET 10 SDK and DATABASE_URL
npm run build        # content, then the website in dist/
npm test             # compares the grammar rules with UniMorph, then builds the content
npm run typecheck
npm run lint         # Biome: formatting and lint rules
npm run format       # fixes what Biome can
npm run test:unit
npm run test:e2e     # plays the built site in a browser, every lesson too; run `npm run build` first
```

The website finds the API at `/api/`, which `npm run dev` passes on to `npm run api`, or to the address in `API_URL`: `API_URL=https://gandrius.povilaskirna.com npm run dev` needs no .NET or Postgres. `test:e2e` starts the API by itself, so it needs `DATABASE_URL`. The course comes from the API. Tests know it from `web/src/content/course.json`, which `npm run content` writes and the site leaves out; one of them checks that both are the same.

`npm ci` also sets up two git hooks. A commit formats and lints the files in it: Biome for TypeScript, CSS and JSON, `dotnet format` for C#. A push runs the type check and the unit tests. Lint rules are in `biome.json`, editor settings in `.editorconfig`, C# style in `api/.editorconfig`. `--no-verify` skips a hook; a pull request checks the same things.

After changing `course/` or `voice/`, run `npm run content`, and restart `npm run api` to see changed lines. Add `-- --project phone --project course` to `test:e2e` to leave out the run through every lesson, which takes about five minutes. `--project accessibility-phone --project accessibility-desktop` checks every page with axe. GitHub Actions runs all of this on every pull request.

## How the website is put together

`web/` is a React app in strict TypeScript, built with Vite:

| Folder in `web/src/` | What it holds |
| --- | --- |
| `api/` | The typed client for the API, and loading the course with it. `schema.ts` is generated |
| `engine/` | Which exercises a lesson has, what counts as right, hearts, streaks and reviews. No React |
| `exercises/`, `player/`, `results/` | Playing a lesson |
| `onboarding/`, `pages/`, `layout/` | Everything around lessons |
| `ui/`, `styles.css` | Buttons, icons, the stork, colours and type |

A lesson is loaded whole before it starts, so a dropped connection doesn't end it. Progress is kept in the browser until there are accounts. `vercel.json` holds the hosting settings and security headers.

`app/` is the first version, which still runs as a claude.ai artifact with Studio. Corrections, recordings and progress made there live in the artifact, **not in this repository**.

## The API

`api/` is an ASP.NET Core solution. It needs the .NET 10 SDK and Postgres. From that folder:

```
export DATABASE_URL=postgresql://postgres@localhost:5432/gandrius
export TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres

dotnet run --project src/Gandrius.Api                # http://localhost:5104/api/health
dotnet run --project src/Gandrius.Api -- migrate     # brings the tables up to date
dotnet run --project src/Gandrius.Api -- import ..   # makes the draft equal to course/ and rules/
dotnet run --project src/Gandrius.Api -- release     # checks the draft and makes it the live version
dotnet run --project src/Gandrius.Api -- deploy ..   # those three together, while other deployments wait
dotnet run --project src/Gandrius.Api -- make-live 3 # goes back to an earlier version
dotnet run --project src/Gandrius.Api -- find ona@example.com  # the learners with this address
dotnet run --project src/Gandrius.Api -- erase <learner id>    # removes one for good, only when they ask for it
dotnet test
dotnet format --verify-no-changes                    # code style, also checked on every pull request
docker build -t gandrius-api .                       # the image Vercel runs
```

The rules for hearts, XP, streaks and reviews are in two languages: `web/src/engine/progress.ts` and `api/src/Gandrius.Domain/Progress/`. The tests of both run the cases in `test/progress-cases.json`, so a change to a rule starts there.

Tests that need Postgres each make a database of their own on the server in `TEST_DATABASE_URL`, and are skipped without it.

`GET /api/health` shows the version and commit that are running, `/api/course` the live course, and `/api/openapi/v1.json` describes every endpoint.

Signing in with Google needs `Authentication__Google__ClientId` and `Authentication__Google__ClientSecret`, and `https://<address>/api/account/google/callback` in the list of allowed addresses at Google. Online it also needs `Authentication__KeyCertificate`, which encrypts the keys that protect the cookies: `sh tools/make-key-certificate.sh` prints one. Emails go out with Resend and need `RESEND_API_KEY`, a key that can only send. Without it, an API in development writes them to its log. Without these settings everything else works. The tests use a stand-in for Google.

The website's typed client is generated. After changing an endpoint, `dotnet build` writes `api/openapi.json`, and `npm run api-client` makes `web/src/api/schema.ts` from it. Commit both: a pull request fails when either is out of date, or when the website no longer fits the API.

The emails are generated too. After changing one in `emails/`, `npm run emails` writes its subject, HTML and text to `api/src/Gandrius.Infrastructure/Email/Templates/`. Commit both. The API puts the values in the place of names such as `{{code}}`; in HTML they have to be escaped first. The comments in `emails/templates/` say what each value looks like. Open `body.html` in a browser to see one.

Mail apps load the pictures and the font from `web/public/email/`. The storks are `web/src/ui/Stork.tsx` as PNGs, because many mail apps don't show SVG. All pictures are three times their size. Emails that were sent long ago still use these files, so don't move or remove them.

Work goes to `dev` through pull requests. Merging `dev` into `main` with a merge commit is a release. Vercel deploys only these two branches, each with a database of its own: `main` is the live site and `dev` the test site.

Vercel deploys the site and the API together: `vercel.json` lists both as services and sends `/api/` to the container. While it builds a deployment, `tools/set-up-database.sh` updates the tables, then imports and releases the course, so git decides what is live until there is a course editor. If that fails, nothing is deployed. `DATABASE_URL_UNPOOLED`, when set, is used for that instead of `DATABASE_URL`.

To add a migration: `dotnet ef migrations add <Name> --project src/Gandrius.Infrastructure -o Database/Migrations`.

## Adding lines

Edit a topic in `course/level-N/skills/`, then run the build. **Never change an `Id`**, because corrections, recordings and progress are stored under it. In a drill, name the word and form and let the rules work out the endings:

```yaml
- Id: 1d-suo-prie-lovos
  Frame: 'Šuo yra prie {lova:gen}.'
  Translation: 'The dog is next to the bed.'
  Rule: prie
```

## Voices

Alice, George, Jessica and Will from ElevenLabs (model `eleven_v4`, language `lt`). All seven levels are done.

```
node tools/voice.js 4 0        # shows how many lines and credits level 4 needs, makes nothing
node tools/voice.js 4 3000     # makes them, using at most 3,000 credits
python3 tools/voice-check.py   # finds clips that are oddly short, long or quiet (needs ffmpeg)
npm run pack
```

`tools/voice.js` holds no key. It expects the network to add the `xi-api-key` header for `api.elevenlabs.io`, as a Claude Code cloud environment does with a network secret. **Never commit a key.**

Single words sound wrong when they're generated alone, so the script reads them in lists of about six and cuts them apart at the pauses. That needs ffmpeg.

If a word still sounds wrong, add it to `voice/pairs.json` with a short lead-in and run `node tools/voice-pairs.js 100`. Alice says the lead-in and then the word, and only the separate word goes into the course:

- An adjective is usually enough: "Didelis autobusas. Autobusas."
- Words stressed on the ending (kava, mašina, arklys) need a whole sentence: "Čia yra kava. Kava."

If a word only works inside its sentence, put that clip in `voice/sentences/` and give its entry in `voice/alice/index.json` the fields `use` (`"sentences"`), `say` and `en`. The app then plays the sentence and shows what it said.

To redo a clip, delete its entry from `voice/<speaker>/index.json` and run the script again.

## Sources and licences

- **Voices:** made with [ElevenLabs](https://elevenlabs.io). The clips of levels 1 to 3 are from its free plan: for non-commercial use, with credit. Levels 4 to 7 are from the paid Starter plan.
- **Topic order:** follows Lithuanian school programmes listed in `course/sources.yaml`. No text was copied from them.
- **Test data:** `data/unimorph-lit.tsv` is from [UniMorph](https://github.com/unimorph/lit), CC BY-SA 3.0. It's used only for testing.
- **Spelling check:** `dictionary-lt`, BSD-3-Clause.
- **Course format:** inspired by [LibreLingo](https://github.com/LibreLingo/LibreLingo). None of its code is used.
