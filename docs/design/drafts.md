# Drafted topics in the admin panel

Proposed, 31 December 2026. Nothing is built yet, and there are [two questions](#questions-for-the-owner).

**This does:** bring many new lines, and whole new topics, into the [admin panel](admin.md) at once. They're marked "Not ready yet". There the owner checks, corrects and records them, and learners see nothing until that's done.

**It doesn't** let anyone write a new topic in the panel, or change a line that learners have already.

## Why

About 125 Practice sentences and five topics about numbers are drafted, and about 300 words come later ([more to learn](front-and-practice.md#more-to-learn)). Each line needs a Lithuanian speaker, and the panel is where they listen, correct and record. But the panel can only add one line at a time, to a lesson that exists.

The files in `course/` aren't the way in either:

- **Until the course is [edited in the panel](../adr/0022-the-panel-is-the-source.md),** each deployment makes the draft the same as those files. So nothing can be corrected on the live site.
- **After that,** nothing reads them any more, and the nightly copy writes over them.

## How a draft becomes a lesson

1. Someone adds files to `drafts/` in a pull request. The checks read them together with the course.
2. The next deployment adds what the database doesn't have yet, all of it as "Not ready yet".
3. The owner goes through the lines in Check, corrects them and makes the recordings.
4. One button marks the checked lines of a topic as ready.
5. The next release takes them along. A new topic goes out only when all its lines are ready.
6. The nightly copy writes them into `course/`. The file in `drafts/` has done its job and can be deleted.

Steps 3 to 5 need the panel to be the source. Before that, the live site shows the drafts, and they can be checked and recorded, but not corrected or marked as ready.

## The files

`drafts/` has a folder for each level, and one file for each topic. They look like the files in `course/`.

**A new topic** also says which topic it comes before. Without `Before` it's the last one of its level.

```yaml
# drafts/level-1/skaiciai.yaml
Skill:
  Id: skaiciai
  Before: gimtadienis
  Name: Skaičiai
  Translation: Numbers
  Grammar: One to ten
  Source: kz1.1
New words:
  - Id: 1w-vienas
    Word: vienas
    Translation: one
Lessons:
  - - 1w-vienas
```

**New lines for a topic that exists** need only its id, the lines, and the lessons they belong to. The lists add to the ones that are there, and an empty list adds nothing. This one goes to the end of the second Practice:

```yaml
# drafts/level-1/maistas.yaml
Skill:
  Id: maistas
Phrases:
  - Id: 1p-megstu-duona
    Phrase: Mėgstu duoną.
    Translation: I like bread.
Practice:
  - []
  - - 1p-megstu-duona
```

**`drafts/lexicon.yaml`** has the verbs, genders and other words that the drafts need and `rules/lexicon.yaml` doesn't have. It has the same form. These words count at once, because they change nothing that learners see.

## The rules

- **Only add.** A line whose id is in the database is left alone, also when it was corrected or taken out. So a deployment can run this again and again. The database keeps lines that were taken out, so they don't come back.
- **A topic that learners don't have yet** takes its name, English, grammar and place from its file at each deployment, because the panel can't change those. Once it's live, the file changes nothing.
- **It runs at the end of the import,** or instead of it once the panel is the source. It takes the same lock, so nobody saves a line in between.
- **A new topic is left out of a release** as long as one of its lines waits. Without this, a release would have half a topic, or stop because "lesson 1 is empty". New means that learners have no line of it. Lines that were taken out don't count.
- **New lines in a topic that learners have** go out one by one, as today.
- **A whole new lesson in a topic that learners have** can't come in this way. Lessons need ids of their own first, as the [course editor](course-editor.md#write-something-new) says.

No tables change: "Not ready yet" and the lines that were taken out are in the database already.

## In the panel

| Where | What's new |
| --- | --- |
| Course | A "Not ready" filter next to the others, and that label on a topic that learners don't have yet |
| A topic with lines that wait | **Mark as ready**, with how many lines it takes. It says how many stay, and why: not checked, marked as wrong, or with a problem |
| Check | "Not ready" as a choice, to go through only those |
| Releases | A new topic is one row with its number of lines. New lines that wait are one row for each topic, not hundreds |
| Start | "No sound yet" counts only what learners have or get next. The drafts are one row of their own: "129 lines aren't ready yet" |

- **Mark as ready takes only lines whose text someone marked as right.** So no drafted line reaches a learner that nobody has read.
- **No sound is only a warning,** as for a release.
- The button sends the lines and their versions, as they were on the screen. A line that someone has changed since then stays, and the page says so.
- **The history** has it for each line, and shows it as one row.

It's one new endpoint, `POST /api/admin/topics/{id}/ready`, with the right `EditCourse`. The new parts are drawn on the [canvas](canvas/README.md) before they're built.

## What happens when

| Case | Result |
| --- | --- |
| A file in `drafts/` has a mistake: an id twice, an unknown topic, a drill that the rules can't make, a word that hasn't been taught | The checks of the pull request fail |
| A draft doesn't fit the database, for example because its id belongs to another topic there | That line is left out, and the log of the deployment names it. The rest goes in, because a draft must not hold up a correction |
| The deployment fails halfway | Nothing was added. It's one transaction |
| The owner corrects a line, and its file changes later | The owner's text stays |
| A draft was a bad idea | Take its lines out in the panel. A topic without lines never goes out |
| The previous version of the site runs again on the same database | It doesn't know the rule about new topics, so its release stops at "lesson 1 is empty". Learners keep what they have |
| The nightly copy runs while drafts wait | It copies versions, and drafts aren't in one |
| A line is in `course/` and in `drafts/` | The one in `course/` counts, because its id is there already |
| The test site | It gets the same drafts. What someone corrects there is gone with the next deployment, as today |
| Someone is past the place of a new topic | They aren't sent back. That's part of [the numbers](front-and-practice.md#numbers), and has to work before the first new topic goes out |

## Order of work, one pull request each

1. **The releases:** leave out a new topic until all its lines are ready. *No tables.*
2. **The files:** `drafts/`, reading and adding them, the checks, and how to write them in [development.md](../development.md). With a decision record, because it adds a second way into the course.
3. **The panel:** the boards first, then the filters, the labels and the shorter lists.
4. **Mark as ready.**

The drafts themselves come after number 2, in pull requests of their own. They don't have to wait for 3 and 4.

**Tests,** besides one for each case above: a draft that was added twice, corrected or taken out stays as it is, both before and after `edit-in-panel`. `edit-in-panel` and the nightly copy still find the same course with drafts waiting. And one browser test marks a topic as ready and releases it.

## Questions for the owner

1. **A folder of their own for drafts?** [Pull request 166](https://github.com/PovilasKirna/Gandrius/pull/166) marks lines in `course/` as `Not ready: true` instead. That's less to build, but it only works until the course is edited in the panel, and after that the nightly copy removes the lines from the files. *Proposed: the folder. Its 129 sentences move there, and the rest of it isn't needed.*
2. **May "Mark as ready" take only checked lines?** It means reading each line once in Check before it can go out. *Proposed: yes.* The course editor said that lines written by AI stay out, because a Lithuanian speaker has to check every line. This keeps that promise, and changes the rule to: they can come in, but not go out unchecked.

## Considered instead

- **Importing a file in the panel.** No deployment, but it needs a page, an upload and its own checks, and the drafts are made in git anyway.
- **Adding them with "Add a line".** Nothing to build, but 125 sentences would be 125 forms, and it can't make a topic.
- **A command that the owner runs for each batch.** It needs the address of the live database each time, and the test site would never have the drafts.

## Later

- A change to a line that learners have already, which waits as "Not ready yet". The louder syllable of 304 words is drafted, for example.
- Writing and arranging topics in the panel, which is part 2 of the [course editor](course-editor.md#write-something-new).
