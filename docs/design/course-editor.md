# The course editor

What it does is agreed, 30 December 2026. The [screens](#the-screens) are drawn. The tables, the endpoints and the order of work are proposed in [Building the admin panel](admin-build.md). Nothing is built yet.

This is one part of the [admin panel](admin.md), which has the rights, the people and the history.

## Why

Correcting one line today means editing a YAML file, a pull request and a deployment. What learners get wrong can only be read with SQL. So a mistake that ten people hit stays there until someone goes looking for it.

The editor closes that circle: see what goes wrong, fix it, release it, see if it helped.

**Who it's for:** people who know Lithuanian and shouldn't need git for it: the owner first, other editors later. On a computer for real work, on a phone to check lines and fix a small mistake.

A **clip** is the sound of one line: a short file with one of the four ElevenLabs voices, made ahead of time. On the screens it's called a recording.

## What it has to do

**1** is the first version: enough to correct the course without git. **2** comes straight after. **3** is for later, or never.

### See what goes wrong

| | What | When |
| --- | --- | --- |
| Hardest lines | Each line and kind of exercise, with how often the first try is right and the most common mistake. By level, topic and exercise | 1 |
| Wrong answers that many gave | One at a time: **accept it**, **it's wrong**, or open the line. What has been decided doesn't come back | 1 |
| Numbers beside a line | The same numbers where the line is edited, counted since its text last changed | 1 |
| Did it help? | One line week by week, with a mark at each release that changed it | 2 |
| Learners by week | How many, how many are new or came back, lessons finished, first tries right | 2 |
| Where people stop | For each lesson, how many finished it and how many went on to the next. Nothing shows this yet | 2 |
| Emails | Sent, opened the app, lessons after a reminder | 2 |
| Reports from learners | "My answer should be right" and "The sound is wrong" after an exercise. They join the list of wrong answers | 2 |

- Never who gave an answer. People can type anything, also about themselves.
- With fewer than ten answers it says "too few answers", not a percentage.
- A better answer isn't always the fix. When a line is hard because the ending is hard, that's the course doing its job.

### Correct a line

| | What | When |
| --- | --- | --- |
| Find a line | By Lithuanian (with or without the marks), English or id. Only those with a problem, without sound, unchecked or changed | 1 |
| Edit a word | Lithuanian and English | 1 |
| Edit a phrase | Also other right answers and the wrong tiles | 1 |
| Edit an ending drill | The sentence with its gap, such as `Nemėgstu {pienas:gen}.`, the rule and the endings to leave out. It shows straight away what the grammar rules make of it: the finished sentence, the choices and the tip | 1 |
| Edit a drill written by hand | The sentence, the choices and the tip | 1 |
| Try it | The line as a learner gets it, in each kind of exercise. Nothing is counted | 1 |
| Problems while typing | Not in the dictionary, a wrong tile that is already in the sentence, a drill the rules can't make | 1 |
| Other right translations | Today only the Lithuanian can have several right answers. In "What does it mean?" one English sentence is right | 2 |
| History of a line | Who changed what and when, old next to new, and a way back | 1 |

- **Letters:** ą č ę ė į š ų ū ž are buttons too, because not every keyboard has them.
- **Another meaning is another line.** Learners' reviews are stored under the line's id. When the English changes a lot, the editor asks whether this should be a new line.

### Teach the dictionary

| | What | When |
| --- | --- | --- |
| "This word is right" | For a word that the dictionary doesn't know, such as a name | 1 |
| Verbs | The three forms the rules need: *mėgti, mėgsta, mėgo* | 2 |
| Words with an unusual gender | So that the rules pick the right endings | 2 |

A word here can change many drills. So the editor shows which ones before it's saved.

### Check lines and sound

About 1,000 lines still need a Lithuanian speaker, and 615 clips haven't been heard by anyone.

| | What | When |
| --- | --- | --- |
| One after the other | The line, its English and its sound. **Right**, **fix** or **skip**, with one thumb or the keyboard. It goes on where you stopped | 1 |
| Text and sound apart | A line can be right while its clip isn't. Changing the text means checking again | 1 |
| "Sounds wrong" | With a note, such as "the stress is on the end" | 1 |
| How far | Per topic: how many are checked | 1 |

### Sound

| | What | When |
| --- | --- | --- |
| Hear a clip | Wherever its line is shown, with the name of the voice | 1 |
| Lines without sound | A list, and a warning before a release | 1 |
| Order the missing clips | Which lines, and how many credits | 2 |
| Make clips in the editor | One button instead of the tool. Needs the ElevenLabs key on the server and a way to cut single words apart | 3 |

A clip belongs to the **text** of a line, not to its id. So a changed line loses its sound at once, and most devices have no Lithuanian voice to replace it. The editor says so while the text is being changed.

It also means that a clip can go online before its text does. So the usual order is: correct the lines, make the clips from the list, then release. For that, the tool that makes the clips (`tools/voice.js`) has to take the texts from the editor's list too. Today it only knows the course in git, which gets a correction after its release. The clips themselves [move out of git](admin-build.md#where-the-recordings-live). Only the sound goes online early, never the draft. Something urgent can go out without sound.

### Write something new

| | What | When |
| --- | --- | --- |
| Add a line | The editor makes the id, and it never changes | 1 |
| Take a line out | It's only marked, so it can come back and its id isn't used again. It shows every lesson that uses it, other topics' too | 1 |
| Arrange the lessons | Put lines in order, move them to another lesson, add a lesson | 2 |
| Topics | Name, English, what grammar it teaches, where it comes from. New ones stay hidden until they have a lesson | 2 |
| Order of topics, names of levels | | 2 |
| Advice | A lesson that uses a word before it's taught, or is much longer than the others | 2 |
| Pictures | Which drawing goes with a word. The drawings themselves stay in the code | 3 |

**Lessons need ids first.** Today a lesson is "the second one of this topic". Put a new one in front, and everybody who finished the second has now finished a lesson they never saw. That has to change before lessons can be moved.

### Release

| | What | When |
| --- | --- | --- |
| What changed | Every line, old next to new, since the live version. One can be put back to how it is live, or [wait](admin.md#several-editors-one-draft) for the next release | 1 |
| Problems | They stop a release, and each links to its line. No sound, or not checked, is only a warning | 1 |
| Release | Learners get it the next time they open the app. A lesson that has started isn't touched | 1 |
| Versions | When, what changed, a short note, and **make this one live again** | 1 |
| Start again from a version | Puts the draft back too, not only the live version | 2 |
| Release at a set time | | 3 |

### Who gets in

Editors and admins, see the [admin panel](admin.md#who-may-do-what). Everything is saved with who did it and when.

## When things go wrong

| What | Then |
| --- | --- |
| Two tabs or two people change the same line | The second is told and sees both. Nothing is overwritten without a word |
| The connection drops while saving | The text stays in the browser, marked as not saved |
| The page is closed with unsaved text | The browser asks first |
| A release was a mistake | Make the version before it live. It takes one click and no deployment |
| A deployment runs during a release | One waits for the other, as deployments already do |
| The database is lost | Every release is also in git |
| Very little data | The insights say so and show no trends |

## What this changes in how it all works

1. **The database becomes the source.** Today each deployment reads `course/*.yaml` and releases it. That would wipe out every correction made in the editor, so it has to stop on the live site before the first one is made. [ADR 12](../adr/0012-course-in-postgres.md) already says so; how it happens gets its own record.
2. **A deployment still has to release sometimes.** When the grammar rules change in the code, the finished drills do too. But it can't use the draft, which may be half done. So each release also keeps what it was made from, and a deployment makes it again from that.
3. **Back to git.** After each release, a job writes the course to `course/*.yaml` and the dictionary to `rules/lexicon.yaml` in a pull request. Both, because a course with a word that the dictionary doesn't know can't be imported. That's the backup, and it's what the test site, a new computer and the tool for the clips use.
4. **Old numbers and new text.** The insights put today's text next to all answers, also those given to the old text. The time of the change isn't enough, because a lesson that started before a release still sends answers to the old text. So each answer has to say which version of the course it was given to. Answers from before that count as old once their line changes.
5. **The first Studio goes.** `app/` was kept for its editor. Some of the build reads files from there, so that moves first.

## Left out on purpose

- Editing how exercises work, the colours or the grammar rules. That's code.
- Lines or translations written by AI. A Lithuanian speaker has to check every line, and there are already 1,000 waiting.
- Other languages than Lithuanian.

## Settled

1. **We edit only on the live site.** The answers are there, a draft is invisible until it's released, and there's only one draft. The test site gets the course from git and is only for trying the editor itself.
2. **Learners can report a line,** in part 2. It finds what numbers can't, such as a wrong stress. Somebody has to read the reports, and `/privacy` has to mention them.
3. **Several right English translations,** in part 2. Until then "accept this answer" only works for answers in Lithuanian.
4. **The tool makes the clips,** as now, but from the list in the editor. They need a deployment before the release. A button would be quicker, but needs a place for the files and a key on the server.

## The screens

The people and the numbers are made up. The phone screens are with the [admin panel](admin.md#the-screens).

**Course:** find a line by level, topic or text.

<img src="admin/course.webp" width="100%" alt="The course: levels 1 to 7 at the top, a search with filters for problems, no sound, to check and changed, the topics on the left, and the lines of each lesson with how often the first try is right.">

**A phrase:** its texts on the left. On the right, how learners get it and how they do.

<img src="admin/line.webp" width="100%" alt="Editing the phrase Aš mėgstu ledus: Lithuanian, English, other right answers, wrong tiles and its recording. Beside it are the exercise to try out and a line chart of first tries right.">

**An ending drill:** the grammar rules make the choices while you type. This one has a problem.

<img src="admin/drill.webp" width="100%" alt="Editing an ending drill: the text before the gap, the word, its form and its rule. The choices and the tip made from it are beside it. A red box says that the dictionary doesn't know Nemegstu and offers Nemėgstu.">

**Two people changed the same line:** the second one chooses.

<img src="admin/conflict.webp" width="100%" alt="A dialog says that Jonas changed this line too. It shows both texts, with the buttons Go on with Jonas's and Save mine instead.">

**Check:** one line after the other, also with the keyboard.

<img src="admin/check.webp" width="100%" alt="Checking a line: a large sound button, the Lithuanian and the English, and the buttons Both are right, Text is wrong, Sound is wrong and Skip.">

**Answers:** what many wrote and was marked wrong.

<img src="admin/answers.webp" width="100%" alt="A list of answers that were marked wrong, each with what people wrote, what is right now, how many people wrote it, and the buttons It's wrong and Accept it.">

**Releases:** what changes, and what stops it.

<img src="admin/release.webp" width="100%" alt="The next release: a list of changed lines, old next to new, one of them with a problem. The button Release it is off until the problem is solved. Earlier versions are listed with a button to go back.">
