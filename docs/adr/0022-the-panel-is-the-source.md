# 22. The database is the source of the course, and git gets a copy

Accepted, 31 December 2026. Replaces what [decision 12](0012-course-in-postgres.md) says about where the course is written.

## Context

The course can be corrected in the admin panel now. But each deployment makes the draft the same as the files in git, so it would wipe out every correction. And without the files, the only copy of the course would be the database.

## Decision

- **The database says itself where its course comes from.** At first that is git, as before. One command, `edit-in-panel`, changes it for good, and refuses unless the live version is the same as the files. From then on nothing imports the course, and lines can be changed in the panel.
- **A deployment releases the live version again,** from what that version was made from. So a better grammar rule reaches the drills, and nothing goes out that is still being written.
- **Once a day, a job at GitHub copies the course back** into `course/` and `rules/lexicon.yaml`. It asks the live site which versions there are, makes one commit for each that git doesn't have, and opens a pull request. It copies which recording each text has too.
- **A copy counts only when it can be read again.** The API reads the files, and they have to be the same course as the version, or the job fails.

## Considered instead

- **A setting at Vercel for where the course comes from.** A setting can get lost, and the next deployment would then wipe out the corrections.
- **The API writes to git at each release.** It would need a key that can change this repository, on a server that everyone can reach.
- **A copy of the whole database.** It has the learners in it, so it can't be in a public repository. Neon keeps its own copies for some days.

## Consequences

- Correcting a line needs no git and no deployment.
- Up to a day of releases is only in the database. The job can also be started by hand.
- After the change, editing `course/` in git does nothing on the live site, and the next copy writes over it. A new verb in `rules/lexicon.yaml` is the same: until the panel can add one, it needs a command of its own.
- A new computer and the test site start with the course as it was at the last copy that was merged.
- Some tests count the lines or name one. When a copy changes those, the test needs the new number or text.
- GitHub has to allow its jobs to open pull requests. Without that the copy is still made, as a branch.
