# A front page, and more ways to practise

Agreed, 31 December 2026. All of the [order of work](#order-of-work-one-pull-request-each) is built, except for what there is [more to learn](#more-to-learn). So the course has no tables, pairs, prices or times yet. What the owner decided is [at the end](#what-the-owner-decided).

**This does:** show visitors what Gandrius is, with an exercise they can try at once, and bring them here from a search. Then it gives learners what they miss today: a page for each word, a view of which endings they know, five new exercises, cards, and a way to tell us about a mistake.

**It doesn't** add lessons without a connection, or a button that starts the progress again. Grammar stays in the notes of a topic, as today.

Every page here is on the [canvas](canvas/README.md), in the last three rows of "The app".

## The front page and the guides

<img src="front-and-practice/front.webp" width="100%" alt="Three pages. First: the front page on a computer, with the stork on its nest, a sentence with a gap to fill in, how it works, seven levels and four free guides. Second: the same page on a phone. Third: the guide to numbers on a phone, with euros to count and a table of one to ten.">

- **Who sees it:** anyone who opens `/` and has no progress in this browser. Everyone else goes to their path, as today. It takes the place of the page with the big picture, and its button leads to the first question.
- **The exercise is a real one,** with the same parts as in a lesson. Its answer isn't saved.
- **"No account needed"** is right under the headline, because it's true and people don't expect it.
- **Four guides at first:** the seven cases, numbers, the alphabet, and greetings. They're at `/guides/cases`, `/guides/numbers`, `/guides/alphabet` and `/guides/greetings`.
- **In the guide to numbers** people count euros up and down, and see how the ending changes: *vienas euras, du eurai, dešimt eurų*, and *euras* again at 21. Each one ends with the others and the button to start.
- **A fifth came later: stress,** at `/guides/stress`. It fills the louder part, as the page of a word does. The accent marks are only in its last section, which says what they mean in a dictionary and not to write them.
- **All guides are at `/guides`,** the newest first, with a cover made of words from each one. The search there reads the words and a few more that people may type, also without the Lithuanian marks. The front page shows four, and a button to the rest. After seven guides a second page begins, at `/guides/page/2`.
- **A new guide** needs a line in `web/src/site/guides.ts`, its page in `pages.ts`, and its name in `vercel.json`. Tests say so when one is missing.
- **Every number on these pages is counted from the course** when the site is built, so it can't get old.

### So that a search finds them

Today every address answers with the same empty page, and the browser fills it in. So the build writes these five pages as finished HTML, each with its own title, description and address. The app then takes over in the browser. The rest of the app stays as it is, and asks search engines not to list it.

There's also `sitemap.xml`, `robots.txt` and `llms.txt`, a short text about the site for AI assistants. All three are made from the list of pages, so a new guide is in them by itself.

Someone with progress would see the front page for a moment before their path. A line of code at the top of the page looks for progress first and hides it. The rules of the site allow no code inside a page, so it's a small file of its own.

## Words and endings

<img src="front-and-practice/words.webp" width="100%" alt="Five phones. First: Practise, with new tiles for cards and for your endings. Second: Your endings, with a bar for each case. Third: the genitive, with a bar for each use. Fourth: the word kava, with all its forms and where this person missed it. Fifth: the notes of a topic, with a table and a word whose louder part is filled.">

### A page for each word

A tap on a word in My words opens `/words/<id>`. It shows the picture, the sound, every form, the lines that have the word in them, and where this person missed it.

- **The forms** come from the rules in C#, worked out when a version is released, as the drills are. Words without forms, such as *ačiū*, show none. An adjective has a table for each gender, and a name has no plural.
- **The lines** only include those that surely say the word. *Miegu* is "I sleep" and also a form of *miegas*, and *gydytojai* can be one woman or several men, so lines with those are left out.
- **"Practise this word"** asks the word and the lines with it that this person has met. When there are fewer than five, others go between, so that the same word doesn't come twice in a row.
- **"Where you missed it"** shows what they wrote or picked in the last three lines that they missed. They're saved already, but until now nothing in the app showed them. The page `/privacy` has to say so. Without a connection, this part is left out.
- **The louder part of the word** is filled. Lithuanian doesn't write it, so somebody who knows has to say it for each word.

### "I know this"

A button on the page of a word. After that the word doesn't come up in Practise, or as an older line in a Reminder. It still comes in the lessons and tests of its own section, because they're the same for everyone.

A wrong answer in a lesson takes it back, and so does Undo. The strength of the word stays as it was.

### Your endings

One bar for each case and each time of a verb: how many of its lines are strong, of those this person has met. **Strong means that it can wait 16 days or longer.** It doesn't promise that they knew it after a week: up to there, every right answer counts, also several on one day. One tap further, the same for each use: after *be*, after *ne*, for a place, and so on. The button practises the weakest.

It's counted in the browser, from what is there already. Only what they missed lately comes from the server. It replaces "Endings only" on Practise.

### Longer times between reviews

Today a line that someone knows well comes back every 16 days, for ever. With 1,000 lines that's more than 60 reviews a day. So it goes on: 1, 2, 4, 8, 16, 32, 64, 128 and 256 days.

- **From 16 days on, a line only gets stronger when it was due.** Practising the same line ten times in an evening proves nothing about half a year.
- **After a miss it goes back to the strength of 8 days at most,** and is due now. So the next right answer gives it 16 days again.
- The bars in My words stay full from 16 days on.

## New exercises

<img src="front-and-practice/exercises.webp" width="100%" alt="Eight phones: a table of a verb to fill in, two pictures for who sees whom, four prices, four clocks, a word to build from syllables, a card to turn over, a wrong answer with a link to report a mistake, and the dialog that asks what is wrong.">

| Exercise | Trains | Comes from |
| --- | --- | --- |
| Fill in the table | All forms of one word side by side | A new kind of line, `Tables`: a verb and a time. The rules fill it in. Not for nouns yet: in one case a noun only has two forms, which is too few for a table |
| Who sees whom? | That the ending says who does it, not the order of the words | A new kind, `Pairs`: a sentence and the words for its two pictures. The wrong answer is the same two, swapped |
| How much is it? | Numbers and money by ear | A new kind, `Numbers`: what is said, and the price. The wrong ones are worked out from it and sound alike: 5, 15, 50, 55 |
| What time is it? | Times by ear, above all *pusė*, which counts towards the next hour | `Numbers` too, with a time |
| Build the word | Spelling | Words, once their syllables are in the course |
| Cards | Quick review of many words | Any word they've met. Only in Practise |

- **A table, a pair and a number are lines like any other,** with an id, a strength and a recording where there's something to hear. So they come back when they're due, and "Your endings" counts the tables.
- **They only ask what was taught.** The course check refuses a table of a time that its section hasn't reached yet, as it does for words.
- **Building a word** is for words of three syllables or more that someone has met, in the lessons of a New step that still give tiles.
- **On a card, people judge themselves.** "I knew it" counts as a right answer, and "Not yet" as a wrong one.
- **Everything works without a mouse,** and a clock says its time to a screen reader. So for someone who can't see it, it's the same as reading the time.

## Telling us about a mistake

A link under the explanation, after a wrong answer and after a right one. It asks what's wrong: "My answer should be right", "The sound is wrong", "The Lithuanian has a mistake", or "The English has a mistake".

- **We save** the line, the exercise, the version of the course, what's wrong, and which answer it was about. Not a copy of the answer, because people can type something about themselves. It stays in one place, and when someone has their data erased, it's gone from the report too.
- **Nobody who reads reports sees whose they are.** So we can't answer them either.
- **There's no field to write in.** People would write about themselves in it, and nobody could answer.
- **Nothing else changes:** no heart comes back, and the lesson goes on.
- **Reading them:** at first with a query, `insights.reports`, next to the other six. The [admin panel](admin.md) then shows them with the wrong answers, as the [course editor](course-editor.md) plans in part 2.

## More to learn

The course has 308 words and not one Practice sentence, although the app is ready for them. It also uses numbers from level 1 on (*trys dovanos*, *dešimt eurų*), but never teaches them.

### Numbers

They come in four new sections, each before the first section that needs it:

| Section | Where | What's new |
| --- | --- | --- |
| One to ten | Level 1, before *Gimtadienis* | *vienas* to *dešimt*, and how old someone is |
| One or two, he or she | Level 2, before *Daug* | *du* or *dvi*, *keturi* or *keturios*, and the word after them: *du namai* |
| Eleven to a hundred | Level 2, before *Parduotuvė* | *-lika*, *-dešimt*, and *eurų* after ten: prices |
| Hundreds, years and dates | Level 4 | *šimtas*, *tūkstantis*, and *pirmas, antras, trečias* for dates |

- **The picture of a number is its digit,** so nobody has to read English in between.
- **Prices, times and "Which number do you hear?"** are the same exercise with something else on the tiles. So numbers are trained by ear from the first section on.
- **Someone who is past such a section already** isn't sent back. It's open to them, and their path goes on where it was.

### In this order

1. **The four sections about numbers.**
2. **Practice sentences for level 1,** about 130, and then one level at a time. That's the plan in [the steps](steps.md) already.
3. **More words,** 300 to begin with, in new sections of levels 1 to 3: at the doctor, in a shop, at a restaurant, on the phone, the weather, clothes.
4. **The new lines:** about 40 tables, 40 pairs, 30 prices and 30 times.

I write drafts. **A Lithuanian speaker checks every line before it's merged,** also the syllables and the louder part of each word. The owner makes the recordings in the [admin panel](admin.md), which shows each line without a clip and what it costs. As a guide, a sentence costs about 21 credits, so 130 are about 2,700.

## What happens when

| Case | Result |
| --- | --- |
| Someone has progress on the server, but this browser forgot it | They see the front page until the server has answered, and then their path |
| They try the exercise on the front page and then start | The first lesson starts as always. The try isn't an answer |
| The site is older than the course | The numbers on the front page are those of the last build. A release of the course from the admin panel starts a new build |
| Code in the browser is switched off | The front page and the guides can be read. The exercise says that it needs it |
| A word has left the course, and someone opens its page | The page for an unknown address |
| "I know this" on two devices, or on one without a connection | It's an event like an answer. The last one counts |
| "I know this" for a word they've never met | It isn't offered. There's no page for it in My words |
| They miss a word they said they know, but only in Practise | It can't come up there |
| They miss it twice in the same lesson | The first miss takes it back |
| An old tab is still open after the new times between reviews | It counts with the old ones, and shows anything above 5 as 5. The server's result replaces it |
| The history is worked out again from the start | The new times apply to old answers too. Reviews can only move later |
| A report is sent without a connection | "That didn't work", with "Try again". It isn't kept for later |
| The same report arrives twice | It has an id from the browser. The second one is skipped |
| Somebody sends hundreds of reports | 20 an hour from one address. After that, a 429 |
| The answer hasn't reached the server yet, or was erased | The report is there without it, and shows it once it has arrived |
| They can't listen now, or a line can't be played | Prices and times are shown in writing instead: *Pusė keturių* over four clocks |
| The version from before gets something new: a line of a new kind, a strength above 5, or "I know this" | It knows them already, see [Two releases](#two-releases) |

## Tables

Everything is added, nothing is changed or removed.

| Table | New |
| --- | --- |
| `progress.known_changes` | An event id, its position in the history, learner, line, known or not, and when. Part of the history |
| `progress.item_memory` | `known_at`, empty when it isn't marked. `strength` can be up to 9, from the second release on |
| `progress.reports` | An id from the browser, the line, the exercise, the id of the answer, what's wrong, the version of the course, and when. Erasing someone's data empties the id of the answer. The query for reports finds the answer by its id and the line together, and never shows whose it is |
| `course.lines` | The new kinds `table`, `pair` and `number`. For a word its syllables, and which one is louder |

## Two releases

While a new version is being put online, the one before it still answers, with the new course and on the same database ([decision 13](../adr/0013-database-changes-during-the-build.md)). It also has to work again if we go back to it. Today it would throw away a word with a strength above 5, refuse an import with one, and not know what to do with a new kind of line or event.

So for each of these three, **one release learns to read it, and only the next one writes it:**

| New | The first release | The second |
| --- | --- | --- |
| Strength up to 9 | The browser and the import accept up to 9, and count anything above 5 as 5 | The longer times |
| "I know this" | The API takes the event | The button |
| Tables, pairs and numbers | The API and the browser leave out kinds of lines they don't know | The first lines of each kind in the course |

## Endpoints

| Endpoint | Does |
| --- | --- |
| `GET /api/course/{version}/words/{id}` | The word with its forms, syllables and the lines that have it in them, each with the form it uses. Can be cached for ever, like the rest of a version |
| `GET /api/progress/mistakes/{id}` | The last three lines with this word that this learner missed, each with their last wrong answer. It says which version of the course is on the screen. 401 without a cookie, never cached |
| `GET /api/progress/mistakes/forms/{form}` | The same for a case or a time, such as `genitive` |
| `POST /api/reports` | Saves a report. Only from this site |
| `POST /api/progress/events` | Takes one more kind of event, `known` |
| `GET /api/course/{version}/items` | A drill also says its case or time, and its use. The new kinds of lines |

## Order of work, one pull request each

**What learners notice first**

1. Reading what comes later: strengths up to 9, and leaving out kinds of lines that we don't know. *Then a release.*
2. The longer times between reviews, in both languages, with the shared cases.
3. Reports: the table, the endpoint, the dialog, the query and `/privacy`.
4. The page of a word with its forms and lines.
5. "I know this" in the API. *Then a release,* and the button after it.
6. "Where you missed it", with `/privacy`.
7. Your endings.

**What visitors notice**

8. The front page, with the finished pages in the build. A decision record, because the app is one page in the browser until now.
9. The guides to the cases, numbers, the alphabet and greetings.
10. `sitemap.xml`, `robots.txt` and `llms.txt`.

**The exercises**

11. Cards.
12. Building a word, and the louder part, with the syllables in the course files.
13. Tables, with a few checked lines to try them.
14. Pairs, the same way.
15. Prices and times, the same way.

**The content** goes on next to all of it, one level or section in a pull request.

**With the admin panel:** it's being built at the same time. Numbers 3, 12, 13, 14 and 15 change tables that it uses too, so each of them starts from the newest `dev`. The course editor has to know the new kinds of lines before the panel becomes the place where the course is written (its number 14).

**Tests,** besides those for each case above: the shared cases for the reviews and "I know this", the finished pages without a browser, one learner in a real browser who tries the exercise on the front page and starts, and one who reports a line. Every new page goes into the accessibility tests, in light and dark.

## What the owner decided

- The boards are fine to start with. The owner looks at them in their own time, so they can still change.
- Nobody sees who sent a report. It also means that we can't answer anybody.
- "I knew it" on a card counts as a right answer. Only the person who cheats loses.
- 300 new words to begin with: at the doctor, in a shop, at a restaurant, on the phone, the weather, clothes.
- Numbers get a guide and lessons of their own.
- The owner checks the Lithuanian, in lists of about 50 lines. Nothing new goes into the course before that.

## Considered instead

- **A site of its own for the front page and the guides,** made with a tool for that. Two looks to keep the same, and the exercise would have to be built twice.
- **Making every page on the server.** Only five pages have something for a search to find.
- **Accent marks for the louder part,** as in dictionaries: *kavà*. Learners would copy them into their answers, where they're wrong.
- **"I know this" as strength 9.** Simpler, but Undo couldn't bring back what was there before.
- **Percentages for the endings.** "9 of 14" says the same, and also how much there is.
- **Reports by email.** Nobody could count them, and the address of the sender would come along.
