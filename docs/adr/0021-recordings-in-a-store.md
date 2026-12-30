# 21. The recordings live in a store, outside git

Accepted, 30 December 2026. Replaces what [decision 12](0012-course-in-postgres.md) says about voice clips.

## Context

The recordings were files in git, and each deployment packed them into one file for each topic. So a better sound for one word needed a commit, a merge and a release. We want to listen to all of them, and to make bad ones again, without any of that.

## Decision

- Each recording is one file in Vercel Blob, named after its SHA-256: `recordings/<hash>.mp3`. A file is never changed or removed. A better recording is another file.
- Postgres says which recording each text plays. The app asks for that list when it opens, at `GET /api/recordings`.
- Browsers get the files at our own address, `/recordings/`, which a rule in `vercel.json` passes on to the store.
- `course/recordings.yaml` has the list for a new database. A deployment adds the texts that have no recording yet, and never changes one that has.

The details are in the [design](../design/admin-build.md#where-the-recordings-live).

## Considered instead

- **Git, as before.** Every new sound would wait for a release.
- **Postgres.** No second place to look after, but each sound would go through the API and the small free database.
- **Cloudflare R2.** Far more reads for free, but one more account and one more key.
- **One file for each topic, in the store.** Fewer reads, but one new recording would mean loading a whole topic again.

## Consequences

- Another recording reaches learners the next time they open the app, without a release.
- A phone loads only the recordings it plays, each once, and keeps them.
- Going back to an earlier recording is always possible.
- Vercel's free plan has 10,000 reads and 2,000 uploads a month, and switches the store off when that's over. Then the lessons go on without sound, apart from what browsers and Vercel still have.
- Only one class, `VercelBlob`, and the rule in `vercel.json` know about Vercel. Another store means copying the files and changing those two.
- If the store is lost, newer recordings have to be made again. The first 1,040 are in the history of git.
