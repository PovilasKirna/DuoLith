# Four kinds of steps, and gold

Built. Agreed on 30 December 2026: the four kinds, their numbers of lessons, and gold. The course has no Practice sentences yet.

The idea behind it is in [How Gandrius teaches](../learning.md). This is how we build it.

## Why

Before this, each circle on the path was one lesson of about 8 exercises, and then it was done. That's enough to meet five lines, not to know them. All circles were the same, and there was nothing to come back for.

**This does:** give each circle a kind (New, Reminder, Practice, Test) and as many lessons as that kind needs. A circle can be turned to gold.

**This doesn't:** change what is taught, or the order of the sections.

<img src="steps/path.webp" width="100%" alt="Seven phones. First: a section with a golden New circle, a green Practice with a check, a Reminder with a ring of two parts of which one is filled, and a grey New, Practice and Test, and a purple circle that says Jump here? in the next section. Under New there is a Practice each time. Second: a card on a New step, with one black button, Start. Third: a card on the last lesson of Practice, with a black button Start and under it a golden one, Hard, for gold. Fourth: a card on a green Reminder, with a black button Practise again and under it a golden one, Go for gold. Fifth: a card on the Test, with only a golden button. Sixth: a section where every circle is gold. Seventh: a card on a golden circle, with only a black button, Practise again.">

## The kinds

| Kind | In the code | Id | Lessons |
| --- | --- | --- | --- |
| New | `new` | `seima-1`, `seima-2` | 3, or 4 with seven lines or more |
| Reminder | `reminder` | `seima-b` | 2. After the first Practice. Not in the first section of the course |
| Practice | `variations` | `seima-p1`, `seima-p2` | One after each New step. 2, and one more for every five sentences it has, up to 5. So five make 3 |
| Test | `review` | `seima-r` | 1, always the hard one |

- The ids of today stay, because progress is stored under them. The review becomes the test, and the code keeps its name for it.
- `practice` is taken in the code: that's the Practise page. So this kind is `variations` there.
- With the course of today that's 529 circles and 1,198 lessons, against 265 now. With five sentences in every Practice it's 1,378. Most sections have 15 or 16 lessons, the longest has 27.

## How it works for the learner

| The step | Looks | Pressing it |
| --- | --- | --- |
| Not reached yet | Grey | Says which step comes first. It can't be started |
| Next, or started | Green with a ring | "Start". On its last lesson also "Hard, for gold". The test has only "Take the test" |
| Done | Green with a check | "Practise again", or "Go for gold". The test has only "Go for gold" |
| Gold | Gold | "Practise again" |
| First step of the next section | The colour of the level | "Jump here?" |

Each kind has its own icon: a star, a dumbbell, a speech bubble and a flag. The ring has one part for each lesson, with gaps between them. A test is one lesson, so its ring is one whole circle. The card says the kind and the lesson: "Practice · lesson 2 of 3".

- **The last lesson can be the hard one.** It has about 15 exercises instead of 8. Phrases are typed or heard, not built from tiles, and some lines come from earlier steps of the section.
- **Without a mistake it turns gold.** After the first mistake the app says that gold is gone, and the lesson goes on. At the end the step is done and green. A mistake costs a heart, as always.
- **Some of this fills the screen for a moment:** the start of the hard lesson, the first mistake, the gold, and the end of a section. When and how: [the guidelines](guidelines.md#moments).
- **Every kind can be turned to gold,** so a whole section can be golden.
- **A green step can be turned to gold at any time,** as often as they like to try. Gold never goes away.
- **Gold is only for gold.** Gold is what we'd like them to go for, so its button is the main one, and the lowest as on every page. Above it is the plain button (`secondary`, black in the dark and white in the light) for the other lesson. When there's no gold to win, the plain one is the only button. The page after a lesson is golden only when the step has turned to gold.
- **Only the next section can be jumped to,** not a step in between. The sections before it stay open. Other levels still open from the level menu.

### XP

| | XP |
| --- | --- |
| A lesson | 10 |
| The hard lesson or the test, until the step is gold | 20 |
| Practise again | 5 |
| No mistakes, in any of them | 5 more |

## Which lines come in which lesson

| Kind | Lines |
| --- | --- |
| New | The first lesson has the first half of its lines, the second has the other half and some of the first, the others have all |
| Reminder | The section before, weakest first. Up to 3 of the 8 exercises are older lines that are due for this person |
| Practice | Its own sentences, each once before any comes again, with the drills of the New step before it. From the second Practice on, about a third comes from the ones before. Without sentences: the lines of that New step, in other exercises |
| Test | Every line of the section, and Practice sentences, about half and half |

**Practice sentences are written in the course files,** next to the phrases, in lists called `Practice`, one for each New step, the way `Lessons` has them. They're lines like any other, with an id, a translation, alternatives and a recording. The course check refuses a sentence with a word that isn't taught in that New step or before it, so nobody has to look for that by eye.

They aren't in the notes of a section, which say what it teaches.

## Who has learnt something already

Every step they finished counts as a whole one, so it's green with a check. **A step before a finished one in the same section counts as finished too.** So someone who has finished a section doesn't find a new Practice and Reminder open in the middle of it. Nobody loses anything or has to start again. Streaks, XP and words stay.

This is worked out when it's needed, not written into the database. So it's also right when we add a step to a section later.

## What happens when

| Case | Result |
| --- | --- |
| They leave in the middle of a lesson | As today: that lesson starts again, the ones before it count |
| They refresh the page | As today: the lesson goes on where it was, the hard one too |
| Two devices finish the same lesson of a step | The ring shows it once. The XP counts for both, as today |
| No hearts left in the hard lesson | As today: wait or practise, then go on. Gold is gone already, because of the mistakes |
| They can't listen now | The hard lesson asks in writing. Gold still counts |
| A wrong try when matching pairs | Doesn't cost a heart today, and doesn't cost the gold |
| A step gets more lessons, because we added lines or Practice sentences | Done stays done, and gold stays gold. Someone in the middle gets one part more |
| They jump to the next section and stop after one lesson | The path goes on there. A started step says where someone is, as a finished one does |
| They jumped over the section before | The Reminder brings it all the same. It shows whether they do know it |
| Nothing is due | The Reminder has only the section before |
| They finished lesson 3 of 3 without a connection, and it arrives after that | The step is done, because it says "3 of 3" |
| An older version of the app is still open | It sends a finished lesson without a number. That completes the step, as it did when that app was made |

## What changes in the code

**The kinds, their order and the number of lessons are worked out in one place,** in C# (`ReleasedCourse`), and come with the course. The browser doesn't work it out again.

**A finished lesson says more.** The event gets the number of the lesson, how many the step had when it was played, and whether it was the hard one: "3 of 3, hard". So the step was done if it was the last one then, whatever the course says when the event arrives or when the history is worked out again. All of it is optional, so events that wait in a browser still arrive. Whether there were mistakes is in it already. As always, the API works out the ring, the gold and the XP itself.

| Table | New |
| --- | --- |
| `finished_lessons` | `part`, `parts` and `is_hard`. Empty for everything before this |
| `answers` | `lesson_id`, optional. So we can see how each kind of step goes, and where people stop. Nothing in the app reads it |
| `lessons_done` | `gold_at` |
| `step_parts` | Learner, step, how many lessons of it are finished. Its own table, so that the version of the app from before doesn't take a started step for a finished one |

An event without a number completes its step, whenever it arrives, and keeps the XP rules from before: 10 for the first time, 5 after that, and 5 more without mistakes. A test gives 20 only when the event has a number. Without one, there's never gold. So working everything out again from the history gives the same result as before.

The rules are in C# and in the browser, as today, and both run the same cases from `test/progress-cases.json`.

## Order of work, one pull request each

1. The kinds and the numbers of lessons, in the course files, the course check and the API.
2. The event, the tables and the rules for the ring, gold and XP, in both languages.
3. Which exercises come in which lesson, for each kind, and the hard lesson.
4. The path: kinds, ring, colours, cards, what is locked. Guidelines too: on the path and after a lesson, gold only ever means gold, so a card without gold to win has only a plain button.
5. The lesson: "Gold is gone" after the first mistake, and what the last page says. Then new pictures for the README.

**The Practice sentences come next to it,** one level at a time: about 130 for level 1 first. The owner checks them, then hears the price, and then they're recorded. A Practice without them works too, with 2 lessons.

The course editor needs the list of Practice sentences as well. That's added to [its design](course-editor.md) when we get there.

Tests: every row of the tables above, also when the history is worked out again, someone with progress from before, and one learner in a real browser who turns a step to gold.

## Considered instead

- **Every circle the same, with one lesson for every two lines.** The first version of this design. It says how long a circle is, not what it's for.
- **One Practice in each section, after everything new.** What came first waits too long, and what came second gets half of the practice it needs. It felt rushed.
- **5 to 8 lessons of Practice from the start.** A section has about 3 sentences today, so each would come up more than ten times. The number grows with the sentences instead.
- **Gold for any last lesson without a mistake.** Then it says little. It should be something to come back for.
- **Losing gold after a while,** as in the first Duolingo. Reviews already bring back words when they're due.
