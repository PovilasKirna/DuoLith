# How Gandrius looks and behaves

The choices that every page shares. Read this before you add or change something people see. If a page needs something else, change this page in the same pull request and say why.

The parts are in `web/src/ui/`, and their colours, sizes and corners in `web/src/theme.css`. Use those instead of values of your own. [ADR 0017](../adr/0017-our-own-component-set.md) says why we have our own. The README, emails and the film also follow [the brand](brand.md).

## Pages

There are three kinds:

| Kind | For | Made with |
|---|---|---|
| With tabs | Places to come back to: Learn, Practise, Words, Settings | `layout/Shell` |
| Full page | One thing to do or decide: signing in, first questions, results, offers, errors. Also something long to read, such as what we save | `ui/Screen` |
| Lesson | An exercise | `player/LessonPlayer` |

A question about the page that's already open is a dialog, not a page.

The pages that the build writes as finished HTML have a layout of their own: the front page, the page with all guides, and each guide. Their buttons follow the same order.

**Their big picture is a day in light mode and a night in dark mode** (`web/src/site/Sky.tsx`), over a forest, a field of wheat with poppies and cornflowers (`web/src/site/Fields.tsx`), and a wooden house. At night there's a moon, and somebody in the house turns the lights on and off. Whatever stands in it stands on something: grass covers the foot of the house, and a nest is on a card or a pole. A hill goes on to the edge of a phone, or comes down to the land. It never ends in the sky. The trees never stand behind words.

### A full page

```
<  back                  Back is at the top left. Leave it out if the page has to be finished.

     Title               Centred, and says what to do or what happened.
  One or two sentences

  Field, picture, codes  This part scrolls when there's no room.


        A link
[    Other button     ]  Always in view at the bottom*, in this order.
[     Main button     ]  The main one is the lowest.
```

\* In a low window (`low:`), the whole page scrolls and the buttons come after the rest. That is a phone on its side, a page that is zoomed in, or very large letters.

- **At the top:** a page with something to fill in or read. **In the middle:** a message with the stork (`Message`).
- **On a page to read** (`pages/LongRead`), such as what we save, a wide window has room beside the text. There, Back is to the left of the title, with its word, and stays in view while the text scrolls. On a phone it's at the top, as everywhere.
- **A form is the whole page** (`onSubmit`), so its button is at the bottom too. A phone's keyboard can cover that button. That's why the keyboard's own key has to do the same, and why six digits send themselves.
- **A lesson fits above the keyboard** (`layout/useKeyboard`). While it's open, the question, the field, the Lithuanian letters and Check are smaller and stay in view, and the stork makes room. Write sizes for this with `keyboard:`.

## Pictures

The drawings of the words are in `app/art.js`. They're flat, in clear colours, and easy to tell apart when small.

- **Only people and animals have a face,** with two small eyes and hardly a smile. A cup or a chair with a face looks like it's for small children, and Gandrius is for everyone.
- Gandrius himself can show what he feels. He's the only one.

## Buttons

### Order

**The next step is always in the same place: the lowest button.** Someone who keeps pressing there gets through the app in the way we think is best, without looking for it. That only works if it's true on every page, card and dialog.

From top to bottom:

1. **Not now, or another way to do the same,** is a link.
2. **Other ways to go on** are white (`secondary`).
3. **One main button,** in amber. When there's only one button, it's this one, except where amber means gold.

**Which one is the main button?** The one that keeps people learning:

| Where | Main button | Above it |
|---|---|---|
| Leaving a lesson | Keep learning | Leave |
| No hearts left | Practise for a heart | Leave lesson |
| After the placement test | Start the first lesson | Look around first |
| Deleting an account | Keep my account | Delete account, in red |

- **It's easy to stay, and never hard to leave.** The other choice is always there, has the full size and says plainly what it does.
- **On a page that people opened to stop something,** such as the one behind "unsubscribe" in an email, stopping is the main button. They have decided already.
- **On the path and after a lesson, amber only ever means gold.** The button for a lesson that can turn a step to gold is the main one. A card without gold to win has only a white button, and the page after a lesson is amber only when the step has turned to gold.
- **When all the choices are equal,** such as ways to sign in, all are white, and the one that most people use is the lowest.

### Size and space

`ui/Button` decides how a button looks, and `Buttons` how far apart they are. A page only chooses the variant and the words.

```tsx
<Buttons>
  <Button variant="link">Not now</Button>
  <Button variant="secondary">Leave it out</Button>
  <Button>Add it</Button>
</Buttons>
```

- **Buttons under each other are the same size,** links too: full width and 54 pixels high.
- **The raised edge is part of the button.** Under every edge there are 16 pixels to the next button or row. `Screen` puts its `footer` in `Buttons` already, and dialogs and other pages do it themselves.
- **The corners, the padding and the letters are part of it too.** Never change them with `className`. If a button needs another look, give `ui/Button` a variant or a size, so that every page has it.
- **`size="sm"` is for one thing on the page,** such as "Copy the key". It stays next to that thing, two in a row, and never stands under a button of the full size.

### Words on a button

- **One line, also at 320 pixels.** That's about 20 letters with an icon and 24 without. If it doesn't fit, use fewer words: "Add an authenticator", not "Add an authenticator app". The text above the button can say the rest.
- Only if no shorter words say the same, use `size="sm"` for all the buttons of that group.

- The label says what happens: "Email me a code", not "Submit". "OK" is only for a message with nothing to decide.
- While something is on its way, all the buttons wait. The page says what went wrong right under the field, or above the buttons if there is no field.
- **When something will be gone,** the button for it is red (`destructive`), and the way back is the main button under it. Then nobody deletes anything by pressing where they always press. Say what will be gone.
- Green and red are also for right and wrong answers, blue is for anything that makes a sound, and `dark` is for amber backgrounds.
- **What someone says in a talk is a speech bubble** (`ui/TalkBubble`). It's blue while it's heard, and a tap plays it. Each of the two people has a side.
- **What plays by itself plays once,** and never without a speaker next to it to hear it again.
- **One outline, never two.** Something chosen already has a coloured border, so the focus makes that border thicker instead of drawing a ring around it (`ui/Choice`).
- **No scrollbar of the system inside a page.** A menu, a dialog or a panel uses `ui/ScrollArea`, whose thin bar only shows while someone scrolls. A page has a thin one in our colour.
- **On a phone, only what's between the bars scrolls** (`layout/Frame`). The page itself never moves, also when someone drags past its end. Buttons that stay in view go in a `PageFooter`. A computer scrolls as a whole next to the menu, so that the scrollbar is at the edge of the window, and so does a low window.
- **A setting has one place.** The daily goal opens from the XP at the top, so it isn't in the settings too.
- **Settings stand in groups** (`ui/Group`): rows without a box, under a small title. Each has an icon that's raised like a button, in a colour of its own. What's rarely needed is one page further, behind a row with an arrow.

## Dialogs

- A sheet from the bottom on phones, and a card in the middle on computers. Always with a cross at the top right.
- The same order of buttons as on a page.
- A dialog that opens by itself never gets in the way of a lesson, and closing it is always a fine answer.

## Moments

A moment fills the screen for a second or two, to mark something that matters. The code is in `web/src/moments/`, and the drawings are on the canvas (`Moment…`).

| Moment | When | Length |
|---|---|---|
| Gold | After the last exercise, before the results, when a step has turned to gold | 2.1 s |
| The hard lesson starts | After its golden button on the path | 1.9 s |
| Gold is gone | After Continue, at the first mistake of a hard lesson | 1.4 s |
| 5 in a row | After Continue, the first time in a lesson | 1.5 s |
| Section done | On the way back to the path, after the last step of a section | 2.1 s |

- **Only after a tap that goes on,** never over a right answer or something to read.
- **It's never in the way.** A tap, Enter or Escape ends it at once, and it goes by itself. So it has no button, and nothing in it that isn't said elsewhere too.
- **The next page comes behind it,** so nobody waits twice. If that page is still loading, the moment stays until it's there.
- **Never two right after each other.** If five in a row are also the end of the lesson, only the results come.
- **A refresh doesn't bring it again.**
- **Less movement:** people who ask their device for that get a still picture, for the same time.
- **Rare things only.** Five is enough. A new one should replace one of these, or be as rare as a finished section.
- At most five words, large enough to read while it moves. The exception is the names on the signs.

## Words

- No emojis. The app has drawings and icons of its own.
- Short sentences and everyday words, in British English. "You" for the learner, "we" for Gandrius.
- Say what happened and what to do next: "That's not the code. 4 tries left." Never blame, and never show an error code.
- Name a thing for what it does if people may not know its name. "Add an authenticator" says more than "Add a second step".

## The admin panel

Editors work here for an hour, mostly on a computer, with many lines at once. So it's denser than the pages for learners, and a few things differ. What isn't here stays the same.

- **On a computer** the menu is on the left, and the page's own buttons are at the top right, next to its title. They're 46 pixels high (`size="side"`) and stand side by side, with the main one last. In a list, each row has its buttons at its end.
- **On a phone** it follows the rules above: large buttons at the bottom, the main one last.
- **Something that's done a thousand times,** such as checking lines, works with one hand on a phone and with keys on a computer. Its buttons stay in view, also under a long line, and two of them can share a row (`size="half"`). The page shows the keys.
- **One amber button on a page** here too. If every row has the same button, it's white.
- Lines and people are real tables, with a heading for each column.
- A chart has one colour and starts at 0. Its first and last values are written out, and it says so if there's too little data.
- No stork, except in the logo.
- Say "recording" or "sound", not "clip".

## The stork

- Gandrius is happy when something went well and sad when something is wrong with the app. The stork is never angry with the learner, and never makes them feel guilty.
- He looks sad for the medal that rolls away, but only for a moment: he looks up again, and the words are "Keep going!".
- At most one on a page. None on pages where people fill something in.

## For everyone

- Light and dark both work. A colour never says something alone: there's a word or a sign too.
- Everything can be reached with a keyboard, and the focus is always visible. A new page puts the focus on its title, its main button or its first field.
- On a phone, opening a page doesn't open the keyboard over other choices.
- Something to tap is at least 44 pixels high.
- Less movement for people who ask their device for it.
- A page works at 320 by 568 pixels without cutting off a word.

## Checked by tests

- `test/web/ui/registry.test.ts`: a full page is a `Screen`, and pages don't make their own buttons or fields, or change a button's size, padding or letters.
- `test/web/player/moments.test.tsx`: which moment comes when, and that it doesn't come twice. `test/web/moments/` has how it ends.
- `test/e2e/app.spec.ts`: every exercise fits an iPhone, and typing fits above its keyboard.
- `test/e2e/accessibility.spec.ts` opens every page, dialog and moment. Add new ones there. On each it checks:
  - contrast, names and roles, in light and dark;
  - with `test/e2e/buttons.ts`, that a group has one main button at most, that it's the lowest, and that links are the highest;
  - with the same file, that a card on the path has an amber button only when there's gold to win;
  - with the same file, that every button has one line of text, that buttons are 54 pixels high, and that there are 16 between them, also next to rows. On a phone, on the smallest phone (320 × 568) and on a computer.

Look at the rest yourself, on a phone (390 × 844), the smallest phone (320 × 568) and a computer.
