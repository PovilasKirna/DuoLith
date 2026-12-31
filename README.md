<p align="center">
  <a href="https://gandrius.povilaskirna.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/media/banner-dark.webp">
      <img src="docs/media/banner.webp" width="100%" alt="Gandrius the stork on his nest above Lithuanian fields. Learn Lithuanian: short lessons, real sentences, every ending explained.">
    </picture>
  </a>
</p>

<h1 align="center">Gandrius</h1>

<p align="center">
  Learn Lithuanian with a stork who tells you <em>why</em>.<br>
  Free, in your browser, on a phone or a computer. No account needed.
</p>

<p align="center">
  <a href="https://gandrius.povilaskirna.com"><b>Start learning</b></a>
  &nbsp;·&nbsp;
  <a href="docs/media/promo.mp4"><b>Watch the film</b></a>
  &nbsp;·&nbsp;
  <a href="#under-the-hood"><b>Look under the hood</b></a>
</p>

https://github.com/user-attachments/assets/4b29be93-061b-4c58-a8d2-be3640b3bacf

## One cat, three endings

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/endings.webp">
  <img src="docs/media/endings-loop.webp" width="100%" alt="The word for cat changes its ending: graži katė, a beautiful cat. Aš matau katę, I see a cat. Trys katės, three cats.">
</picture>

In Lithuanian, the end of a word tells you what the word is doing. Gandrius drills one ending at a time, inside real sentences, until picking the right one feels natural.

## Get it wrong, find out why

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/lesson.webp">
  <img src="docs/media/lesson-loop.webp" width="100%" alt="A learner picks the ending “as” in “Knyga yra ant stal_”. The app answers: not quite. After ant, use the genitive, so stalas becomes stalo.">
</picture>

A wrong ending doesn't just turn red. You see the rule behind it, hear the right sentence, and get another go before the lesson ends.

## Hear it said

<img src="docs/media/voice.webp" width="100%" alt="Gandrius calling out the nine letters English doesn’t have: ą, č, ę, ė, į, š, ų, ū and ž">

Four voices speak the lessons. Listen, slow it down, then tap or type what you heard.

## From first letter to full sentences

<img src="docs/media/levels.webp" width="100%" alt="A path climbs through seven numbered levels to the stork’s nest. Seven levels, 85 topics, over 1,000 short lessons.">

- **Start where you are.** Begin from zero, or take a short test and skip ahead.
- **Remember it.** Words come back for review just before you'd forget them.
- **Keep going.** Daily goals, streaks and hearts, with a stork who cheers.
- **Day or night.** It follows your device's light or dark mode.

<p align="center">
  <a href="https://gandrius.povilaskirna.com"><b>Start your first lesson</b></a>
</p>

---

## Under the hood

<img src="docs/media/engine.webp" width="100%" alt="The rules write the endings. The noun lova, bed, becomes lovos, lovai, lovą and lovoje. The rules agree with 99.5% of 25,460 word forms from UniMorph.">

The hard part of a Lithuanian course is getting every ending right. So the ending drills don't store the answer. A drill names a word and a form, and a grammar engine works out the ending and the wrong options:

```yaml
- Id: 1d-suo-prie-lovos
  Frame: 'Šuo yra prie {lova:gen}.'
  Translation: 'The dog is next to the bed.'
  Rule: prie
```

```mermaid
flowchart LR
  course["Lessons<br>YAML in git"] --> check
  rules["Grammar rules<br>C# domain"] --> check
  dictionary["Lithuanian<br>dictionary"] --> check
  check{"Every line<br>right?"} -- yes --> release["Numbered release<br>Postgres"]
  check -- no --> refused["Release refused,<br>with the reasons"]
  panel["Corrections in<br>the admin panel"] --> check
  release --> api["REST API<br>ASP.NET Core"]
  course --> web["Website<br>React"]
  api -. "typed client,<br>generated" .-> web
```

- **Checked against real data.** The rules are compared with every noun, adjective and verb in [UniMorph](https://github.com/unimorph/lit)'s Lithuanian set. Each accepted difference is [listed](api/tests/Gandrius.Domain.Tests/Grammar/Golden/unimorph-accepted-differences.tsv), so a new one fails the build.
- **Every step gets played.** On each pull request, a [test learner](test/e2e/learner.ts) reads the screen, listens to the clips and finishes a lesson of each of the 529 steps in a browser. A unit test goes through the others.
- **A mistake stops the release.** The API [refuses a release](api/src/Gandrius.Application/Course/CourseChecker.cs) with a word that isn't in the dictionary or a drill that doesn't work, and can go back to any earlier version.
- **The site and the API can't drift apart.** The website's client is generated from the API, and a pull request fails if they no longer match.

| Part | Built with |
| --- | --- |
| **Website** | React 19, strict TypeScript, Vite, Tailwind, Motion, Radix |
| **API** | C# on ASP.NET Core and .NET 10, EF Core, Clean Architecture |
| **Data** | Postgres on Neon |
| **Tests** | Vitest, Playwright, xUnit |
| **Hosting** | Vercel: the site, and the API as a container |

### Run it

Needs Node 22 or later.

```bash
npm ci
API_URL=https://gandrius.povilaskirna.com npm run dev
```

This uses the live API, so you need no .NET or Postgres. In PowerShell, set the address first: `$env:API_URL = "https://gandrius.povilaskirna.com"`.

[Working on Gandrius](docs/development.md) covers the API, the tests and adding lessons. [How Gandrius teaches](docs/learning.md) says what a lesson is for and what comes back when. [Decision records](docs/adr/README.md) say what was chosen and why, and [Voices](docs/voices.md) how the lines are recorded.

## Licences and credits

| What | Licence |
| --- | --- |
| Code | [AGPL-3.0](LICENSE). Use it and change it, but if you run a changed version for others, share its source |
| Lessons in `course/`, and the word drawings | [CC BY-NC-SA 4.0](course/LICENSE). Share and adapt them with credit, not for profit, under the same licence |
| Voice clips in `voice/` | Made with [ElevenLabs](https://elevenlabs.io). Non-commercial use only, with credit to ElevenLabs |
| The Gandrius name, the stork and the images in `docs/media/` | All rights reserved. If you publish your own version, give it its own name and mascot |

- **Test data:** `data/unimorph-lit.tsv` is from [UniMorph](https://github.com/unimorph/lit), CC BY-SA 3.0. It's used only for testing.
- **Spelling check:** `dictionary-lt`, BSD-3-Clause.
- **Topic order:** follows Lithuanian school programmes listed in `course/sources.yaml`. No text was copied from them.
- **Course format:** inspired by [LibreLingo](https://github.com/LibreLingo/LibreLingo). None of its code is used.
- **Film:** music and some sounds made with ElevenLabs.

Gandrius is an independent project and isn't connected to Duolingo.
