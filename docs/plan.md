# Plan

What we're building, in what order. Why things are done the way they are is in the [decision records](adr/README.md).

## What this project is for

Gandrius is a portfolio piece that should show product engineering, front-end depth and full-stack depth. It's free to use and non-commercial, so free hosting plans and the current voices are fine. Charging for it would need a paid Vercel plan and a paid ElevenLabs plan first.

## Who does what

**Browser:** runs the lesson, plays sound, checks answers straight away, and keeps answers on the device until the API has them.

**API:** course versions, the grammar check, accounts, answer history, XP, streaks, hearts, and which words to review next.

The API works out XP and streaks from the submitted answers. It doesn't accept totals from the browser.

## Order of work

1. The site online, with a tiny ASP.NET Core container in the same Vercel project. *Built.*
2. The new design in React. *Built.*
3. The API: grammar rules, course import and course versions. The app loads its lessons from it. *Built.*
4. Guest progress: answers, XP, streaks, hearts and reviews. See the [design](design/guest-progress.md). *Built.*
5. Sign-in with Google, emailed codes and passkeys, and then the [reminder emails](design/reminders.md), which are off until people switch them on. See the [design](design/sign-in.md). *Built.*
6. [Four kinds of steps, and gold](design/steps.md), as described in [How Gandrius teaches](learning.md).
7. The [admin panel](design/admin.md) with the [course editor](design/course-editor.md), in [this order](design/admin-build.md). *The first version is built.* What's left is to [edit the live course in it](development.md#from-git-to-the-panel).
8. A [front page, and more ways to practise](design/front-and-practice.md): a page for each word, your endings, new exercises, reports, and more to learn.
9. The words, longer sentences, short talks and texts that take people [from A1 to B2](learning.md#from-the-first-word-to-b2). The course has the grammar for it, but less than a third of the words.

## Still to check

- **Vercel containers are in beta.** They run on the free plan (tested on 29 December 2026). If that changes, the image can go to Azure Container Apps.
- **First request after a quiet period:** the container took about 0.7 seconds to start. It stops about half a minute after its last request, so this will be common. The database's wake-up time comes on top.

## Ideas for later

Not part of the first public version.

- **Request tracing:** follow one tap from the browser through the API to the database with OpenTelemetry.
- **Pronunciation scoring:** learners speak and get a score. Needs a paid speech service, and Lithuanian quality has to be tested first.
- **Public case study page:** the architecture, the main decisions and what we'd do differently.
