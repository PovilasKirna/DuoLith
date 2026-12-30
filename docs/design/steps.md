# Steps with several lessons, and gold

Being changed, 30 December 2026: the owner wants kinds of steps (new, practice, reminder, test), each with its own number of lessons. Don't build this version.

## Why

Each circle on the path is one lesson of about 8 exercises today, and then it's done. That's enough to meet five lines, not to know them. And there's nothing to come back for.

**This does:** a circle takes several lessons to fill, and can be turned to gold.

**This doesn't:** change the course files, the grammar or what is taught.

<img src="steps/path.webp" width="100%" alt="Six phones. First: a golden circle, a green one with a check, a green one with a ring of three parts of which one is filled, a grey one, and a purple one that says Jump here? in the next topic. Second: a card on a lesson before the last, with one black button, Start. Third: a card on the last lesson, with a black button Start and under it a golden one, Hard, for gold. Fourth: a card on a green circle, with a black button Practise again and under it a golden one, Go for gold. Fifth: a section where every circle is gold, and the next section with Start. Sixth: a card on a golden circle, with only a black button, Practise again.">

## Words

- A **step** is a circle on the path. What the code and the course files call a lesson today.
- A **lesson** is what you do in one go. A step has 1 to 4 of them, and its ring has one part for each.
- A **section** is a topic, such as "Mano kambarys", with its coloured bar.

## How it works for the learner

| The step | Looks | Pressing it |
| --- | --- | --- |
| Not reached yet | Grey | Says which step comes first. It can't be started |
| Next, or started | Green with a ring | "Start". On its last lesson also "Hard, for gold" |
| Done | Green with a check | "Practise again", or "Go for gold" |
| Gold | Gold | "Practise again" |
| First step of the next section | The colour of the level | "Jump here?" |

- **How many lessons:** half as many as the step has lines, rounded up. So each line comes up about four times. Of the 180 steps, nearly all get 3 or 4. A review is one lesson.
- **Each lesson is harder than the one before:** first recognise the line, then build it from tiles, then hear it and write it.
- **The last lesson can be the hard one.** It has about 15 exercises instead of 8. Phrases are typed or heard, not built from tiles, and some lines come from earlier steps of the section.
- **Without a mistake it turns gold.** After the first mistake the app says that gold is gone, and the lesson goes on. At the end the step is done and green. A mistake costs a heart, as always.
- **A review can be turned to gold too,** so a whole section can be golden.
- **A green step can be turned to gold at any time,** as often as they like to try. Gold never goes away.
- **Gold is only for gold.** Gold is what we'd like them to go for, so its button is the main one, and the lowest as on every page. Above it is the plain button (`secondary`, black in the dark and white in the light) for the other lesson. When there's no gold to win, the plain one is the only button. The page after a lesson is golden only when the step has turned to gold.
- **Only the next section can be jumped to,** not a step in between. The sections before it stay open. Other levels still open from the level menu.

### XP

| | XP |
| --- | --- |
| A lesson | 10 |
| The hard lesson, until the step is gold | 20 |
| Practise again | 5 |
| No mistakes, in any of them | 5 more |

## Who has learnt something already

Every lesson they finished counts as a whole step, so it's green with a check. Nobody loses anything or has to start again. Streaks, XP and words stay.

## What happens when

| Case | Result |
| --- | --- |
| They leave in the middle of a lesson | As today: that lesson starts again, the ones before it count |
| They refresh the page | As today: the lesson goes on where it was, the hard one too |
| Two devices finish the same lesson of a step | The ring shows it once. The XP counts for both, as today |
| No hearts left in the hard lesson | As today: wait or practise, then go on. Gold is gone already, because of the mistakes |
| They can't listen now | The hard lesson asks in writing. Gold still counts |
| A wrong try when matching pairs | Doesn't cost a heart today, and doesn't cost the gold |
| We add lines to a step, so it needs a fourth lesson | Done stays done, and gold stays gold. Someone in the middle gets one part more |
| They finished lesson 3 of 3 without a connection, and it arrives after that | The step is done, because it says "3 of 3" |
| An older version of the app is still open | It sends a finished lesson without a number. That completes the step, as it did when that app was made |

## What changes in the code

**The number of lessons is worked out in one place,** in C# (`Lesson`), and comes with the course. The browser doesn't work it out again.

**A finished lesson says more.** The event gets the number of the lesson, how many the step had when it was played, and whether it was the hard one: "3 of 3, hard". So the step was done if it was the last one then, whatever the course says when the event arrives or when the history is worked out again. All of it is optional, so events that wait in a browser still arrive. Whether there were mistakes is in it already. As always, the API works out the ring, the gold and the XP itself.

| Table | New |
| --- | --- |
| `finished_lessons` | `part`, `parts` and `is_hard`. Empty for everything before this |
| `lessons_done` | `gold_at` |
| `step_parts` | Learner, step, how many lessons of it are finished. Its own table, so that the version of the app from before doesn't take a started step for a finished one |

An event without a number completes its step, whenever it arrives. So working everything out again from the history gives the same result as before.

The rules are in C# and in the browser, as today, and both run the same cases from `test/progress-cases.json`.

## Steps, one pull request each

1. The number of lessons, in the course and the API.
2. The event, the tables and the rules for the ring, gold and XP, in both languages.
3. Which exercises come in which lesson, and the hard lesson.
4. The path: ring, colours, cards, what is locked. Guidelines too: on the path and after a lesson, gold only ever means gold, so a card without gold to win has only a plain button.
5. The lesson: "Gold is gone" after the first mistake, and what the last page says. Then new pictures for the README.

Tests: every row of the tables above, also when the history is worked out again, someone with progress from before, and one learner in a real browser who turns a step to gold.

## Considered instead

- **Two or three lessons for every step.** Simpler, but steps have 3 to 8 lines, so some would drag and others rush.
- **Gold for any last lesson without a mistake.** Then it says little. It should be something to come back for.
- **Losing gold after a while,** as in the first Duolingo. Reviews already bring back words when they're due.
