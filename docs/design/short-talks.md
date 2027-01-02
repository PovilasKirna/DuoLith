# Short talks

Agreed on 2 January 2027, and [all five steps](#order-of-work-one-pull-request-each) are built. Learners don't get any talks yet, because nobody has written one. What was decided is [at the end](#what-the-owner-decided).

**This does:** add talks of two to four lines between two people, such as ordering in a café, and questions about them. They're for levels 3 and 4, one in each section. It's the third row of [the goal we keep coming back to](../plan.md#a-goal-we-keep-coming-back-to).

**It doesn't** add longer texts for level 5 and up, or speaking. Those need designs of their own.

## Why

Someone at A2 can [manage in a shop, at the doctor's or on the road](../learning.md#from-the-first-word-to-b2). Today every exercise is about one sentence alone. So people can build *Su pienu ar be pieno?*, but never have to know what to answer.

## What learners do

<img src="short-talks/exercise.webp" width="100%" alt="Four phones with the same talk between a waiter and Ona, who orders tea without milk. First: the question What does Ona want?, the four lines of the talk as speech bubbles, and three answers in English. Second: the same, but the bubbles only show sound waves. Third: the question What does Ona say?, with the last bubble empty and three answers in Lithuanian. Fourth: after a right answer, each line has its English under it.">

The example still has to be checked by a Lithuanian speaker.

There are two kinds of questions:

| | Asks | Answers | Trains |
| --- | --- | --- | --- |
| **About the talk** | "What does Ona want?" | Three, in English | Understanding |
| **The reply** | "What does Ona say?" One line is missing | Three, in Lithuanian | Knowing what to say next |

- **The question is there first,** so people know what to listen for.
- **The talk plays by itself, once,** line after line with a short pause. The bubble that speaks is blue. A tap on a bubble plays only that line.
- **The first time, people read along.** After that they only hear it, and the text comes with the answer.
- **One question each time.** A talk has two or three questions, and each lesson asks another one. So a talk stays short, and it's still worth hearing again.
- **For a reply, the talk stops before the missing line.** What comes after it would give it away.
- **After the answer,** every line is there with its English. The answers that nobody picked go away, so there's room for it.
- **The names over the bubbles are in English,** such as "The waiter". Nobody has to know *padavėjas* for this.
- **The right line is always in view after an answer.** On a small phone the talk scrolls to it by itself.
- **All states are on the [canvas](canvas/README.md),** on the page Exercises (`ExTalk…` and `ExReply…`): right, wrong, in writing, the smallest phone, a computer and dark mode.

## Where it comes

**In Practice and in the test, as the last exercise.** There's no new kind of step. A talk is made of words and rules that people know, in sentences they haven't seen, and that's what [Practice is for](../learning.md#the-four-kinds-of-steps).

| Where | What it asks |
| --- | --- |
| First lesson of the Practice that has it | The first question, with the text |
| The other lessons of that Practice | The next questions in turn, only heard |
| The test | The reply, only heard |
| Practise, and a Reminder when it's due | Any of its questions, only heard |

- **At most one in a lesson,** in the place of one of the 8 exercises.
- **Usually it's in the last Practice of a section,** because the whole section has been taught by then.
- **A talk doesn't count as a Practice sentence.** So it never changes how many lessons a step has. And a Practice that has only a talk keeps the lines of its New step, as today. That matters, because no section has Practice sentences yet.
- **It's a line like any other:** with an id, a strength, hearts, XP and "Report a mistake". A miss comes again at the end of the lesson.

## How it's written

In the course files:

```yaml
Talks:
- Id: 3s-kavineje
  Translation: At the café
  People:
  - Name: The waiter
    Voice: zilvinas
  - Name: Ona
    Voice: rima
  Turns:
  - Who: The waiter
    Phrase: Ko norėtumėte?
    Translation: What would you like?
  - Who: Ona
    Phrase: Norėčiau arbatos.
    Translation: I’d like some tea.
  - Who: The waiter
    Phrase: Su pienu ar be pieno?
    Translation: With milk or without milk?
  - Who: Ona
    Phrase: Be pieno, prašau.
    Translation: Without milk, please.
  Questions:
  - Question: What does Ona want?
    Answer: Tea without milk
    Wrong: [Tea with milk, Coffee without milk]
  - Reply to: 3
    Wrong: [Štai jūsų sąskaita., Ko norėtumėte?]
```

Its id goes into a list of `Practice`. The right reply isn't written again, because it's the next line of the talk.

In "Add many", with a new heading, `Talk`, and more about it in the lines under it:

```
Practice 2
Talk: At the café
  person: The waiter, zilvinas
  person: Ona, rima
  The waiter: Ko norėtumėte? = What would you like?
  Ona: Norėčiau arbatos. = I’d like some tea.
  The waiter: Su pienu ar be pieno? = With milk or without milk?
  Ona: Be pieno, prašau. = Without milk, please.
  question: What does Ona want? = Tea without milk
  wrong: Tea with milk
  wrong: Coffee without milk
  reply to: 3
  wrong: Štai jūsų sąskaita.
  wrong: Ko norėtumėte?
```

### Rules for a good talk

They're also in [How Gandrius teaches](../learning.md#rules-for-the-content).

- **Something happens in it.** Someone orders, asks the way or says what hurts.
- **Each line fits the level,** as any sentence does.
- **The wrong answers are about the same things.** "Tea with milk" makes people listen. "A red car" doesn't.
- **A wrong reply is wrong for everybody.** *Su pienu, prašau* isn't what Ona says, but it's a good answer to the waiter, so it can't be a wrong one.

### What the course check refuses

- Fewer than two lines or more than four, or not exactly two people.
- Fewer than two questions or more than three, or none of them a reply.
- A question without exactly two wrong answers.
- The same answer twice in one talk. Insights only see which answer was given, so it also has to say which question it was.
- A word that isn't taught by that Practice, in a line or in a wrong reply.
- A word that the dictionary doesn't have.
- A talk in a New step. It's only for Practice.
- A voice other than Rima or Žilvinas.

Whether a wrong reply is really wrong, only a person can say. Check shows the whole talk with its questions, and one mark counts for all of it. A change anywhere in it asks for a new one.

## The sound

**Each person needs one voice, and the app can't do that today.** A text has one recording, and every line with that text plays it. The waiter would say *Ko norėtumėte?* as Jessica and *Štai jūsų sąskaita* as Will.

So a talk says which voice each person has, and **its lines play the recording of that text in that voice:**

1. the one that was chosen for the text in that voice,
2. or else the one that the text plays everywhere, when it has that voice,
3. or else none, and the talk is [shown in writing](#what-happens-when).

So learners only hear what somebody has chosen, [as today](admin-build.md#from-a-bad-recording-to-a-good-one). And **it has to say this text and nothing more.** Some recordings say a whole sentence around a word, and that could give the missing reply away. The panel refuses to choose one of those for a talk, and the second rule passes over it.

All other lines play what they play today.

- **Recordings are made and chosen in the panel,** as now, one for each line of the talk. Learners get a new one without a release.
- **Rima and Žilvinas,** because both are native speakers.
- **The price:** the 24 sections of today, each with a talk of four lines of about 22 letters, are about 2,100 credits. It's less where Rima has read a text already.
- **Wrong replies have no sound,** and picking a reply doesn't play it. Otherwise the one with sound would be the right one.

## What happens when

| Case | Result |
| --- | --- |
| They can't listen now | The talk is shown in writing. Gold still counts |
| A talk in writing asks for the reply | The missing line stays empty, and the lines after it only come with the answer |
| One line has no recording in its voice | The whole talk is shown in writing, and nothing plays by itself. Lines with sound can still be tapped |
| The phone doesn't let it play by itself | "Tap the speaker to listen", as today. The first tap plays the whole talk, also when it's on a bubble |
| They answer before it has ended | It stops |
| They tap a bubble while it plays | It stops, and plays only that line |
| The connection drops in the lesson | The recordings of the lesson are loaded at its start, also those of the talk. One that's missing shows the talk in writing, and says why |
| They refresh the page | The lesson goes on with the same question |
| The talk was changed since then | The lesson starts again, as for any line that has changed |
| No room, on a phone of 320 × 568 | The page scrolls. The question is at the top, and Check stays in view |
| Someone can't see the bubbles | A screen reader gets a list: who speaks, and a button to hear it. The text is left out as long as it's only heard |
| A talk is taken out of the course | As for any line: it isn't asked any more, and the history stays |
| An old page is still open | It leaves the talk out, as it does for every kind of line that it doesn't know |
| Two talks have the same line with the same voice | They share the recording |

## Tables

Everything is added, nothing is changed or removed.

| Table | New |
| --- | --- |
| `course.lines` | The new kind `talk`. Its content is JSON already, so there's no new column |
| `course.spoken_by_voice` | New: a text, a voice and the recording that was chosen. One row for each text and voice |

**Two releases.** The version from before refuses a list of Practice with something else than a phrase in it. So the code goes live in one release. The first talk comes only after the next one, when the version from before knows talks too. Then we can still go back to it.

## Endpoints

| Endpoint | Change |
| --- | --- |
| `GET /api/course/{version}/items`, and the one for a lesson | The new kind `talk`, with its people, lines and questions |
| `GET /api/recordings/talks` | New: the recordings that were chosen for a text in a voice. The page finds the second rule's in `GET /api/recordings`. It's apart from that one, because an old page knows only one for each text |
| `GET /api/admin/lines` and `/lines/{id}` | A talk has a recording for each of its lines |
| `PUT /api/admin/spoken` | Takes a voice too, for a line of a talk |

Answers and reports need no change. The kinds of exercise are saved by name, and the new names are `talk` and `reply`. So Insights shows both apart from each other.

## Order of work, one pull request each

1. **The new kind of line in the API:** the files in `course/`, the course check, the steps, and the copy back to git. The website leaves it out.
2. **The sound:** the table and its endpoint. The nightly copy takes the choices along to git, in `course/recordings-by-voice.yaml`, and a new database starts with them.
3. **The exercise:** both kinds of questions, the rule for which recording plays, and where it comes in a lesson. `learning.md` and the guidelines change here too.
4. **The panel:** a page for a talk, its recordings, and Check.
5. **"Add many", and Claude's tools.**

Then [two releases](#tables), and the first talk, *At the café*. We look at how people do with it before we write the other 23.

**Tests,** besides one for each case above: the shared cases for the steps, with a talk and no sentences; a talk that goes from the panel to a release and back to git as the same course; and the test learner, who has to answer both kinds of questions. Both go into the accessibility tests, in light and dark, and with the text hidden.

## What the owner decided

On 2 January 2027:

1. **A talk is part of Practice and the test,** without a step of its own. It needs no fifth kind of step, and nobody's progress changes.
2. **The questions are in English** in levels 3 and 4. A question in Lithuanian tests the question as well as the talk. From level 5 on they could be in Lithuanian.
3. **Rima and Žilvinas are the voices of all talks.** All of Žilvinas's lines have to be made.
4. **A talk asks one question each time.** Two in a row would need an exercise with two answers, and the lesson, the hearts and the history all count one.

## Considered instead

- **A step of its own on the path,** with its own icon. It would stand out more. But it's a fifth kind to explain, and finished sections would have a new step in them.
- **Each line of the talk as a phrase of its own,** and the talk only a list of them. They would share recordings and translations. But then a phrase has one voice for all talks, and correcting it for one talk changes the others.
- **The recording named in the talk itself.** No new table. But then every better recording needs a release.
- **One recording for the whole talk.** It sounds more natural. But nobody could tap a single line, and one bad word means paying for all of it again.
- **Wrong replies made by the app,** from other phrases of the section. Some of them would be good answers.
- **Writing the reply.** There are too many right ones to list.
- **Talking freely with an AI.** It costs money for each learner, and nobody has checked what it says.
