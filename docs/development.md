# Working on Gandrius

The app sits on top of the content, and the content sits on top of the grammar rules:

| Folder | What it holds |
| --- | --- |
| `rules/` | Lithuanian grammar: noun, adjective and verb forms (`lt.js`), and the verbs and exceptions it needs (`lexicon.yaml`) |
| `course/` | The levels. One YAML file per topic, plus where each topic comes from (`sources.yaml`) |
| `voice/` | The spoken lines, one folder per speaker, with an index of which clip says what |
| `api/` | The C# API |
| `web/` | The website |
| `app/` | The first version of the app, kept for its Studio. `course.js`, `voice.js` and `voice/` are generated and not in git |
| `tools/`, `test/` | Scripts that build and check everything |

## Develop

Needs Node 22 or later.

```
npm ci
npm run dev          # builds the content, then starts the app with live reload
npm run content      # checks every line against the rules and dictionary, and packs the voices
npm run build        # content, then the website in dist/
npm test             # compares the grammar rules with UniMorph, then builds the content
npm run typecheck
npm run lint
npm run test:unit
npm run test:e2e     # plays the built site in a browser, every lesson too; run `npm run build` first
```

After changing `course/` or `voice/`, run `npm run content`; the open page reloads. Add `-- --project phone` to `test:e2e` to leave out the run through every lesson, which takes about five minutes. GitHub Actions runs all of this on every pull request.

## How the website is put together

`web/` is a React app in strict TypeScript, built with Vite:

| Folder in `web/src/` | What it holds |
| --- | --- |
| `app/` | The routes, and the services that pages share |
| `api/` | The typed client for the API. `schema.ts` is generated |
| `engine/` | Which exercises a lesson has, what counts as right, hearts, streaks and reviews. No React |
| `exercises/`, `player/`, `results/` | Playing a lesson |
| `onboarding/`, `pages/`, `layout/` | Everything around lessons |
| `ui/`, `theme.css` | Our own component set: buttons, fields, dialogs, icons, the stork, colours and sizes |

A lesson is loaded whole before it starts, so a dropped connection doesn't end it. Progress is kept in the browser until there are accounts. `vercel.json` holds the hosting settings and security headers.

### Components

`ui/` works like shadcn/ui, with our own look. The files are ours to change, and every page uses them instead of styling its own button:

```tsx
<Button variant="secondary" size="sm">Leave</Button>
<Button asChild><Link to="/words">My words</Link></Button>
```

- **Variants and sizes** are lists in the component, made with `cva`. A look that is needed twice becomes a variant.
- **`cn`** joins class names. When two set the same thing the last one wins, so `className` can always change a component.
- **`theme.css`** has the colours in light and dark, the text sizes and `--radius`, which every corner follows. Use its names, such as `text-lg` and `rounded-xl`, rather than a size of your own.

`registry.json` makes the set a shadcn registry, so another project can install from this repository:

```
npx shadcn add PovilasKirna/Gandrius/button
```

A new component goes in `registry.json` too, with what it imports; a unit test fails until it does. The stork and the word drawings are left out, because they have [other licences](../README.md#licences-and-credits).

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
dotnet test
dotnet format --verify-no-changes                    # code style, also checked on every pull request
docker build -t gandrius-api .                       # the image Vercel runs
```

Tests that need Postgres each make a database of their own on the server in `TEST_DATABASE_URL`, and are skipped without it.

`GET /api/health` shows the version and commit that are running, `/api/course` the live course, and `/api/openapi/v1.json` describes every endpoint.

The website's typed client is generated. After changing an endpoint, `dotnet build` writes `api/openapi.json`, and `npm run api-client` makes `web/src/api/schema.ts` from it. Commit both: a pull request fails when either is out of date, or when the website no longer fits the API.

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

Recording the lines is in [voices.md](voices.md).

## The film and images

The images in `docs/media/` were designed in Claude Design. The film is drawn by code in `tools/film/`: `film.js` draws the picture for any moment, and `mix.py` mixes the sound. To make it again (needs ffmpeg, and Python with numpy):

```
npm run content
node tools/film/render.js 4.5,12.9   # single pictures, to check a change
node tools/film/render.js            # the whole film, into docs/media/promo.mp4
```
