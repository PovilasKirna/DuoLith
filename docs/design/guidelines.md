# How Gandrius looks and behaves

The choices that every page shares. Read this before you add or change something people see. If a page needs something else, change this page in the same pull request and say why.

The parts are in `web/src/ui/`, and their colours, sizes and corners in `web/src/theme.css`. Use those instead of values of your own. [ADR 0017](../adr/0017-our-own-component-set.md) says why we have our own.

## Pages

There are three kinds:

| Kind | For | Made with |
|---|---|---|
| With tabs | Places to come back to: Learn, Practise, Words, Settings | `layout/Shell` |
| Full page | One thing to do or decide: signing in, first questions, results, offers, errors | `ui/Screen` |
| Lesson | An exercise | `player/LessonPlayer` |

A question about the page that's already open is a dialog, not a page.

Only the first page, with its big picture, has a layout of its own. Its buttons follow the same order.

### A full page

```
<  back                  Back is at the top left. Leave it out if the page has to be finished.

     Title               Centred, and says what to do or what happened.
  One or two sentences

  Field, picture, codes  This part scrolls when there's no room.


[     Main button     ]  Always in view at the bottom,
[    Other button     ]  in this order.
        A link
```

- **At the top:** a page with something to fill in or read. **In the middle:** a message with the stork (`Message`).
- **A form is the whole page** (`onSubmit`), so its button is at the bottom too. A phone's keyboard can cover that button. That's why the keyboard's own key has to do the same, and why six digits send themselves.
- **A small button for one thing on the page,** such as "Copy the key", stays next to that thing. Two of them share a row.

## Buttons

1. **One main button,** in amber, for what most people want. It comes first.
2. **Other ways to go on** are white (`secondary`), under it.
3. **Not now, or another way to do the same,** is a link, last.

- The label says what happens: "Email me a code", not "Submit". "OK" is only for a message with nothing to decide.
- While something is on its way, all the buttons wait. The page says what went wrong right under the field, or above the main button if there is no field.
- **When it can't be undone,** the way back comes first and the red button (`destructive`) second. Say what will be gone.
- Green and red are also for right and wrong answers, blue is for anything that makes a sound, and `dark` is for amber backgrounds.

## Dialogs

- A sheet from the bottom on phones, and a card in the middle on computers. Always with a cross at the top right.
- The same order of buttons as on a page.
- A dialog that opens by itself never gets in the way of a lesson, and closing it is always a fine answer.

## Words

- Short sentences and everyday words, in British English. "You" for the learner, "we" for Gandrius.
- Say what happened and what to do next: "That's not the code. 4 tries left." Never blame, and never show an error code.
- Name a thing for what it does if people may not know its name. "Add an authenticator app" says more than "Add a second step".

## The stork

- Gandrius is happy when something went well and sad when something is wrong with the app. The stork is never angry with the learner, and never makes them feel guilty.
- At most one on a page. None on pages where people fill something in.

## For everyone

- Light and dark both work. A colour never says something alone: there's a word or a sign too.
- Everything can be reached with a keyboard, and the focus is always visible. A new page puts the focus on its title, its main button or its first field.
- On a phone, opening a page doesn't open the keyboard over other choices.
- Something to tap is at least 44 pixels high.
- Less movement for people who ask their device for it.
- A page works at 320 by 568 pixels without cutting off a word.

## Checked by tests

- `web/src/ui/registry.test.ts`: a full page is a `Screen`, and pages don't make their own buttons or fields.
- `test/e2e/accessibility.spec.ts`: contrast, names and roles, on every page in light and dark. Add new pages there.

Look at the rest yourself, on a phone (390 × 844), the smallest phone (320 × 568) and a computer.
