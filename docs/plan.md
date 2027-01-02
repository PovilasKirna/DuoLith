# Plan

What we're building, in what order. Why things are done the way they are is in the [decision records](adr/README.md).

## What this project is for

Gandrius is a portfolio piece that should show product engineering, front-end depth and full-stack depth. It's free to use and non-commercial, so the current voices are fine. The site is on Vercel Pro, and the database and the emails are on free plans. Charging for it would need a paid ElevenLabs plan first.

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
6. [Four kinds of steps, and gold](design/steps.md), as described in [How Gandrius teaches](learning.md). *Built.* The sentences for the Practice steps are still missing, in every level.
7. The [admin panel](design/admin.md) with the [course editor](design/course-editor.md), in [this order](design/admin-build.md). *The first version is built,* and the live course is [edited there](development.md#from-git-to-the-panel). So are [new topics and many lines at once](design/new-content.md), and [Claude's way to add them](design/claude-in-the-panel.md). [Making many recordings in the background](design/making-many-recordings.md) is a proposal. What's left is the rest of [part 2](design/course-editor.md#what-it-has-to-do).
8. A [front page, and more ways to practise](design/front-and-practice.md): a page for each word, your endings, new exercises, reports, and more to learn. *Built,* except for what there is [more to learn](design/front-and-practice.md#more-to-learn).

## A goal we keep coming back to

**The course takes people [from A1 to B2](learning.md#from-the-first-word-to-b2).** It has the grammar for that, but less than a third of the words, and only short sentences. This is never one piece of work. It comes back each time we add to the course, and it can start now, because new content can be added in the admin panel.

| | What | Done when |
| --- | --- | --- |
| 1 | **More words** in every level, most of all from level 3 on | Each level has as many as [its row](learning.md#from-the-first-word-to-b2) says |
| 2 | **Longer sentences** from level 3 on | Most of them have a second part |
| 3 | **Short talks** in levels 3 and 4, and **texts with questions** from level 5 on | Each section of those levels has one. The talks have [a design](design/short-talks.md) that's agreed, and the texts need one first |

One level at a time, from level 1 up, because a word can only be used after it was taught. Each time, count the words again and update the table in [Where the course is now](learning.md#where-the-course-is-now).

## Still to check

- **Vercel containers are in beta.** They run on the free plan (tested on 29 December 2026). If that changes, the image can go to Azure Container Apps.
- **First request after a quiet period:** the container took about 0.7 seconds to start. It stops about half a minute after its last request, so this will be common. The database's wake-up time comes on top.

## Ideas for later

Not part of the first public version.

- **Request tracing:** follow one tap from the browser through the API to the database with OpenTelemetry.
- **Pronunciation scoring:** learners speak and get a score. Needs a paid speech service, and Lithuanian quality has to be tested first.
- **Public case study page:** the architecture, the main decisions and what we'd do differently.
