# Plan

What we're building, in what order. Why things are done the way they are is in the [decision records](adr/README.md).

## What this project is for

Gandrius is a portfolio piece that should show product engineering, front-end depth and full-stack depth. It's free to use and non-commercial, so free hosting plans and the current voices are fine. Charging for it would need a paid Vercel plan and a paid ElevenLabs plan first.

## Who does what

**Browser:** runs the lesson, plays sound, checks answers straight away, and keeps answers on the device until the API has them.

**API:** course versions, the grammar check, accounts, answer history, XP, streaks, hearts, and which words to review next.

The API works out XP and streaks from the submitted answers. It doesn't accept totals from the browser.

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
- **Email for signing in** needs a domain of our own. Until there is one, only Google works. See the [design](design/sign-in.md).
- **Public or private repository:** it's private now, so employers can't read the code.

## Ideas for later

Not part of the first public version.

- **Request tracing:** follow one tap from the browser through the API to the database with OpenTelemetry.
- **Pronunciation scoring:** learners speak and get a score. Needs a paid speech service, and Lithuanian quality has to be tested first.
- **Public case study page:** the architecture, the main decisions and what we'd do differently.
- **Reminder emails:** a daily job for streaks about to end. Needs consent and an unsubscribe link.
