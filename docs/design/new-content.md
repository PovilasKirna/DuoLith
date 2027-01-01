# New content in the admin panel

Built. Agreed with the owner, 31 December 2026.

**This does:** make new topics, add many lines at once, and mark a whole topic as ready, all in the [admin panel](admin.md). With what's there already, all work on the course happens on the site. Deployments are only for new features, and git only gets [a copy](../adr/0022-the-panel-is-the-source.md).

**It doesn't** change how a line is corrected, recorded or released.

## Why

The panel can correct a line and add one to a lesson that exists. But about 125 Practice sentences and five topics about numbers are drafted, and about 300 words come later ([more to learn](front-and-practice.md#more-to-learn)). One form for each line is too slow for that, and nobody can make a topic without git.

## From an idea to a lesson

1. **Make a topic,** or open one that's there.
2. **Paste the lines.** The page shows what it read and what's wrong with it. They're saved as "Not ready yet".
3. **Go through them in Check:** read each one, correct it, and make the recordings.
4. **Mark as ready.** One button takes all the lines of the topic that someone marked as right.
5. **Release.** A new topic goes out only when all of it is ready.

## Make a topic

"New topic" on the Course page asks for its name, the English, the grammar it teaches, its level, which topic it comes after, and how many lessons it has. The server makes the id from the name, and it never changes, because progress is stored under it.

- **The same page changes a topic.** The name, the English and the grammar can always be corrected. Learners get them with the next release.
- **Its place and its number of lessons can change until learners have it.** After that, a lesson in another place would be one that they never saw but have finished. Lessons need ids of their own before that's possible, as the [course editor](course-editor.md#write-something-new) says.
- **Only an empty lesson at the end can go.**
- **Learners don't have it yet?** The topic says so, and how many lines still wait.

## Add many lines

"Add many" is next to "Add a line". It has one large field, and next to it what was read, line by line.

```
Lesson 1
brolis = brother
  syllables: BRO-lis
Turiu {brolis:acc}. = I have a brother.
  rule: turėti
gerti = to drink
  time: present
[Šunį] mato katė. = The cat [sees] the dog.
  who: katė
  whom: šuo
Pusė keturių. = Half past three.
  shows: 3:30

Practice 1
Mėgstu duoną. = I like bread.
  also: Aš mėgstu duoną.
  wrong tiles: pieną, sūris
```

- **One line each:** the Lithuanian, `=`, and the English. Two columns pasted from a spreadsheet work too.
- **What ends with a full stop, a question mark or an exclamation mark is a phrase.** Without one, it's a word. All of the course is written like that already. With curly brackets, it's an ending drill.
- **More about a line** goes under it: `also`, `wrong tiles`, `syllables`, `rule` and `avoid`. `also` can be there more than once.
- **What goes under it can also say what it is:** `time` makes it a table of a verb, `who` and `whom` a pair with two pictures, and `shows` a price, a time or a number.
- **The two words of a pair** have to be in the course already, with a picture. So new words come in one list, and their pairs in the next.
- **`Lesson 1` or `Practice 1` says where the next lines go.** Lines before the first of these go where the field above the list says.
- **Drills with their own choices** still have only the form for one line.
- **At most 200 lines at once.**

The page reads the list while someone types. Then the server looks at it, as it does for a single line: words that the dictionary doesn't have, drills that the rules can't make, and Practice sentences with a word that hasn't been taught. The lines are put into the course together for that, so a sentence can use a word from the same list.

**A line with a problem can be saved,** because it waits anyway. A line that couldn't be read can't, and the page says which one it is and why.

**What a lesson has already isn't added again.** So a second press after a lost connection adds nothing twice, and neither does an old list with ten new lines at its end.

## Mark as ready

A topic with lines that wait has a button with how many it takes: "Mark 24 as ready". Under it stands what stays, and why: not checked, marked as wrong, or with a problem.

- **It only takes lines whose text someone marked as right.** So no line written by AI reaches a learner before a person has read it.
- **No sound is only a warning,** as for a release.
- **The browser sends the lines with their versions.** A line that someone has changed since then stays as it is, and the page says so.

## What a release takes along

- **A topic that learners don't have is left out** while one of its lines waits, or one of its lessons is empty. Otherwise they'd get half a topic, or the release would stop because "lesson 1 is empty".
- **New lines in a topic that learners have** go out one by one, as today.
- **The Releases page** shows a new topic and changed names in a list of their own. When more than three lines of a topic wait, they're one row, not hundreds of rows. It opens when someone wants to see them.
- **The Start page** counts what waits apart: "129 lines aren't ready yet". "No sound yet" only counts what learners have or get next.

## Endpoints

All need the right `EditCourse`, and answer with a 409 while the course still comes from git.

| | |
| --- | --- |
| `POST /api/admin/topics` | Makes a topic. Its id is in the answer |
| `PUT /api/admin/topics/{id}` | Changes one. It sends what was on the screen too, so nobody writes over someone else's change |
| `POST /api/admin/topics/{id}/lines/preview` | What's wrong with a list. It saves nothing |
| `POST /api/admin/topics/{id}/lines` | Adds a list, all of it or nothing |
| `POST /api/admin/topics/{id}/ready` | Marks lines as ready |

No tables change. The history has two new kinds: a topic was made, and a topic was changed.

## What happens when

| Case | Result |
| --- | --- |
| The answer to "Make it" gets lost, and someone presses again | The same topic. One with the same texts in the same level isn't made twice |
| A name is taken | The id gets a number that can't be mistaken for one of its lessons |
| Two people change the same topic | The second is told and sees it as it is now |
| The page is closed with a list in it | The browser asks first, and the list is still there in that tab |
| Someone is past the place of a new topic | They aren't sent back. It's open to them, and their path goes on where it was |
| Someone has finished the whole level, and hasn't started the next one | The new topic comes next, as a step that they skipped would. Nothing says whether they skipped it or it wasn't there. The next level is open to them too |
| A new topic was a bad idea | Its lines are taken out or stay as they are. It never goes out |
| All lines of a new topic are ready, but one has a problem | The release stops at it, as for any other line |
| The previous version of the site runs again on the same database | It doesn't know the rule about new topics, so its release stops at an empty lesson. Its history can't show the new kinds, so that page fails until the newer version is back |
| The nightly copy | It has the topic once it's released, in a file of its own. The source is `intro`, as for a topic that comes from no school programme |

## Order of work, one pull request each

1. **Topics:** make and change one, and what a release takes along.
2. **Many lines at once.**
3. **Mark as ready,** the filter "Not ready", and the shorter lists on Releases and Start.

**Tests,** besides one for each case above: one goes the whole way through the API, from a new topic to a release that learners get. The new pages go into the accessibility tests, in light and dark.

## Considered instead

- **A `drafts/` folder in git, which each deployment adds to the database.** It would be a second way into the course, and content would need a deployment again.
- **Uploading a file.** The same as pasting, with one step more.
- **The form of the files in `course/`.** It's exact, but every line needs an id and four lines of text, and nobody wants to write that by hand.

## Later

- New verbs and genders for the dictionary. The panel can only say that a word is right.
- Moving lines and lessons, and new lessons in a topic that learners have.
