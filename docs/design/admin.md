# The admin panel

What it does is agreed, 30 December 2026. The [screens](#the-screens) are drawn. The tables, the endpoints and the order of work are in [Building the admin panel](admin-build.md). Everything with a **1** is built.

One place to run Gandrius, for several people with different rights. The [course editor](course-editor.md) is its largest part and has its own document. **1**, **2** and **3** mean the same in both: the first version, straight after, and later or never.

## The parts

It's at `/admin`, on the same site and with the same accounts. The menu shows only what someone may use. Learners never download its code.

| Part | For | Who | When |
| --- | --- | --- | --- |
| Start | What needs attention: problems in the draft, wrong answers to look at, lines without sound, lines left to check | Everyone here | 1 |
| [Course](course-editor.md) | Lines, checking, the dictionary, releases | Editors, admins | 1 |
| [Insights](course-editor.md#see-what-goes-wrong) | What learners get wrong, how many come back, how emails do | Editors, admins | 1, more in 2 |
| People | Accounts, and who may do what | Admins | 1 |
| History | Who changed what and when, in every part | Admins | 1 |
| Site | Whether the reminders ran, how many emails are left today, which version is online | Admins | 3 |

Checking lines, wrong answers and releases have their own places in the menu, because people come here for one of them.

A new part needs a page, a line in the menu and a right. Signing in, rights, the history and the look are there already.

## Who may do what

| | Learner | Editor | Admin |
| --- | --- | --- | --- |
| Learn | yes | yes | yes |
| Change the draft, check lines and sound, decide on wrong answers | | yes | yes |
| See the insights, without names or addresses | | yes | yes |
| Release, and go back to an earlier version | | | yes |
| See accounts, and give or take rights | | | yes |
| See the history of everything | | history of lines | yes |
| Make and end the keys with which [Claude works on the course](claude-in-the-panel.md) | | | yes |

- **In the code each of these is a right of its own,** and a role is a list of them. So a new role, such as someone who only checks lines, or editors who may release, is a small change.
- **The API decides.** Hiding a button is only for the looks. Each request reads the role from the database, so taking it away works at once, not when the cookie ends.
- Everyone else gets the page for an unknown address, and the API answers with a 404.

## Adding an editor

1. They make an ordinary account and add a passkey or an authenticator app.
2. An admin finds them by address, gives them the name that the others will see, and makes them an editor. One line says what the chosen role does, here and when someone's role changes. The table above isn't on the page: nobody can change it there, and it's far from the choice.
3. They get an email, and "Admin" shows up in the menu on the left, or in their settings on a phone.

The first admin is made with a command, because nobody is there yet to do it.

## People

| | What | When |
| --- | --- | --- |
| Editors and admins | Who they are, since when, who added them, and when they were last here | 1 |
| Find an account | By its whole address | 1 |
| A name for the others | Accounts only have an address. Editors shouldn't see each other's, so an admin gives each a name, such as "Ona". Only admins see the addresses | 1 |
| Give or take a role | Takes a sign-in from the last ten minutes, as changing an account does now | 1 |
| Sign someone out everywhere | For a lost phone or laptop | 1 |
| All accounts | A list by date, with pages: since when, last visit, level, ways to sign in. Never their answers | 2 |
| Someone asks for their data, or to erase it | Today a command. Here with a second confirmation. Erasing can't be undone, putting an account away can | 2 |

Guests have no address and no name, so they only count in the numbers. An admin sees people's addresses, so `/privacy` has to say so before this goes online.

## Keeping it safe

Someone who gets in can change what every learner sees, or read their addresses.

- **A strong sign-in, each time.** The panel opens after signing in with a passkey or with two steps. Google or a code alone isn't enough, also when the account has a passkey.
- **New keys need an old one.** Someone with a role can only add a passkey, or change the two steps, with one they already have. Otherwise whoever reads their emails could make themselves a key.
- **No role without a key.** The role can only be given once the passkey or the two steps are there.
- **Lost every key?** Another admin first takes the role away.
  - Someone who only had passkeys can still sign in with Google or a code, as a learner. They add a new passkey and get the role back.
  - Someone with two steps who has also lost the app and the recovery codes [can't get back in](sign-in.md), and an admin can't change that. Otherwise a stolen admin account could open every other one. They make a new account with another address, and that one gets the role. Their progress stays with the old one.
  - If it was the only admin, the command that makes the first one gives the role to the new account.
- **There's always an admin.** The last one can't be removed, and can't delete their account.
- **An email to all admins** when a role is given or taken, and to the person it's about. It uses the same emails and counts as the others.
- **The history can't be changed** from the panel. It keeps who, what, when, and old and new, but no names or addresses, only which account it was. So erasing someone still erases them, and their changes then say "somebody who left".

Deleting an account takes its role away. Signing in again brings the account back, but not the role.

## Several editors, one draft

- **One draft for all.** Everyone sees the same lines and who changed them last.
- **Not ready yet.** A changed line can be marked so. The release then leaves it as it is live, and the change waits. Without this, one person's release would take along what another has half done.
- **Two people on the same line:** the second to save is told, and sees both. Nothing is overwritten without a word.
- **Checking counts per person.** Whoever changed a line can also check it. The panel shows both names, so an admin can see it before a release.

## Left out on purpose

- Seeing one learner's answers. It isn't needed to improve the course.
- Signing in as somebody else.
- Teams, comments, and tasks for people.
- Blocking accounts. Learners can't reach each other, so there's nothing to block them for.

## Settled

**Only admins release, at first.** A release reaches everyone at once, and with a few editors one last look is worth it. It's one line to change later.

## The screens

The people and the numbers are made up. The ones of the course are in [its own document](course-editor.md#the-screens). Some show things from part 2 already. Learners by week are built, and a line week by week isn't.

Where the panel differs from the drawings:

- **Insights:** the filters are with the hardest lines, because learners and lessons have no level or kind of exercise.
- **A line:** its numbers are by kind of exercise, not by week. That's "Did it help?" from part 2.
- **On a phone:** only the start, correcting a line, checking and new recordings are drawn. The other pages follow the [guidelines](guidelines.md).

**Start:** what needs attention, most urgent first.

<img src="admin/start.webp" width="100%" alt="The start page of the admin panel. A list says: one problem stops the next release, 9 wrong answers to look at, 3 lines without sound, 1,028 lines left to check. Beside it are the next release and what happened lately.">

**Insights:** learners and first tries week by week, then the hardest lines.

<img src="admin/insights.webp" width="100%" alt="Insights: four numbers for the last week, two bar charts with learners and first tries right for each week, and a table of the hardest lines with the most common mistake.">

**People:** give someone a role, and see who has one.

<img src="admin/people.webp" width="100%" alt="People: a search by address found an account with a passkey, with a field for a name and buttons to make them an admin or an editor. Under it are a table of the editors and admins, and one of what each role may do.">

**History:** who changed what.

<img src="admin/history.webp" width="100%" alt="History: a table for each day with the time, the person, what they did, and the text before and after.">

**Recordings that sound wrong:** part of Check. Make a new one for each, or open one. The price is always on the button. "Listen to these" then plays the new ones one after the other, and "Both are right" puts the recording in the course too.

<img src="admin/sounds.webp" width="100%" alt="Check, showing what sounds wrong: a table of recordings with a button to hear each, what is wrong with it, whether there are new ones to compare, and a button to open it. A button at the top makes one for each, for 112 credits. Under the table are the credits used this month and by whom.">

**Making a new recording:** listen to all of them, and choose the one for the course. If trying again doesn't help, change how it's made.

<img src="admin/sound.webp" width="100%" alt="The word tortas. On the left are three recordings, each with a button to hear it. One is in the course, and the others have a button that says use this one. On the right is how to make a new one: alone, with words before it or in a sentence, the words that the voice reads, and six voices. The button at the top says make a new one, 23 credits.">

The same on a phone, light and dark:

<img src="admin/sound-phone.webp" width="60%" alt="Two phone screens, light and dark, with the word tortas and three recordings to choose from. The buttons at the bottom say change how it's made, try again for 23 credits, and use this one.">

**On a phone,** light and dark: the start page, correcting a line, and checking lines with one thumb.

<img src="admin/phone.webp" width="100%" alt="Four phone screens: the start page as a list, a form to correct a line, and one line to check with a large sound button and buttons for both are right, text is wrong and sound is wrong, in light and dark.">

What the panel does differently from the learners' pages is in the [guidelines](guidelines.md#the-admin-panel).
