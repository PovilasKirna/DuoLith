# Technical decisions

Agreed on 29 December 2026. When a decision changes, edit it here and say why.

## What this project is for

Gandrius is a portfolio piece that should show product engineering, front-end depth and full-stack depth. It's free to use and non-commercial, so free hosting plans and the current voices are fine. Charging for it would need a paid Vercel plan and a paid ElevenLabs plan first.

## Decisions

| Area | Decision | Why |
| --- | --- | --- |
| Front end | React single-page app, Vite, strict TypeScript | Lessons run in the browser, so server rendering adds little |
| Styling | Tailwind theme with our own colours and sizes, Motion, Radix | Matches the design canvas, with accessible dialogs and menus |
| Components | Our own set in `web/src/ui`, built like shadcn/ui: `cva` variants, `cn`, Radix, and a `registry.json` | One place decides how a button looks. shadcn's own components would need most of their styles replaced |
| Backend | C# on ASP.NET Core, EF Core | It's the stack the portfolio needs to show |
| Backend structure | Clean Architecture: Domain, Application, Infrastructure, Api | Many .NET teams expect it. The cost is that small changes touch several projects |
| API | REST. TypeScript types and calls are generated from the OpenAPI file | The build fails when the app and the API don't match |
| Database | Postgres on Neon | Standard Postgres with a free plan |
| Hosting | One Vercel project: the site, and the API as a Docker container under `/api`, in Frankfurt next to the database | One web address keeps sign-in cookies simple. The container can move to another host |
| Connection loss | A lesson that has started can be finished. Starting one needs a connection | Avoids a service worker, downloads and harder syncing |
| Accounts | Start as a guest. Save progress later with Google or an emailed link | Anyone can try a lesson at once, and we store no passwords |
| Course content | Lives in Postgres, edited online as drafts and released as numbered versions | A release can be undone, and nobody's lesson changes halfway through |
| Licences | AGPL-3.0 for the code, CC BY-NC-SA 4.0 for the lessons. The name and the stork are reserved | Anyone can read, run and learn from it, but not turn it into a closed or paid copy |
| Grammar rules | Move from `rules/lt.js` to C#. The JavaScript is then deleted | The API can refuse to release a line with a wrong ending |

## Who does what

**Browser:** runs the lesson, plays sound, checks answers straight away, and keeps answers on the device until the API has them.

**API:** course versions, the grammar check, accounts, answer history, XP, streaks, hearts, and which words to review next.

## What follows from this

- The browser downloads a whole lesson, including its accepted answers and clips, before it starts.
- The API works out XP and streaks from the submitted answers. It doesn't accept totals from the browser.
- Each submitted answer has its own id, so sending it twice after a dropped connection counts once.
- Item ids never change, because progress is stored under them.
- The grammar code goes in Domain and depends on nothing else. The C# version must pass the same UniMorph comparison before the JavaScript is removed.
- Until there is a course editor, `course/*.yaml` stays the source, and each deployment imports and releases it. Once there is an editor, the database is the source, that import goes, and each release is exported to git as a backup.
- Vibration uses no package. Android has `navigator.vibrate`. iPhones only tick when a finger flips a switch, so `web/src/ui/TapTick.tsx` hides one over each button (the idea is from [ios-haptics](https://github.com/tijnjh/ios-haptics)). Packages that trigger it from a script, such as web-haptics, stopped working in iOS 26.5.
- Voice clips stay static files on the site. A new or changed line has no sound until its clip is made, so the editor must show which lines are silent.
- Database migrations and the course import run while Vercel builds a deployment, because the build already knows that deployment's database. The previous version keeps running until the new one is ready, so a migration must also work with that one: add first, remove in a later release.

## Order of work

1. Put the current site online, and test a tiny ASP.NET Core container on the same Vercel project.
2. Build the new design in React, starting with the letter exercise. The course still comes from generated files.
3. Build the API: grammar rules, course import and course versions. The app then loads lessons from it.
4. Guest progress: answers, XP, streaks, hearts and reviews.
5. Sign-in with Google and emailed links.
6. The course editor.

## Still to check

- **Vercel containers are in beta.** They run on the free plan (tested on 29 December 2026). If that changes, the image can go to Azure Container Apps.
- **First request after a quiet period:** the container took about 0.7 seconds to start. It stops about half a minute after its last request, so this will be common. The database's wake-up time comes on top.
- **Email service** for sign-in links: not chosen yet.

## Ideas for later

Not part of the first public version.

- **Request tracing:** follow one tap from the browser through the API to the database with OpenTelemetry.
- **Pronunciation scoring:** learners speak and get a score. Needs a paid speech service, and Lithuanian quality has to be tested first.
- **Public case study page:** the architecture, the main decisions and what we'd do differently.
- **Reminder emails:** a daily job for streaks about to end. Needs consent and an unsubscribe link.
