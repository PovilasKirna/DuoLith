# 12. The course lives in Postgres, in numbered versions

Accepted, 29 December 2026

## Context

Lines are corrected all the time. A correction shouldn't change a lesson that someone is playing, and a bad one should be easy to undo.

## Decision

The course is edited as a draft and released as a numbered version that never changes. Going back means making an earlier version live.

## Considered instead

- Only files in git. Every correction would then need a deployment.

## Consequences

- A page gets everything from the version that was live when it was opened.
- Item ids never change, because progress is stored under them.
- Until there is an editor, `course/*.yaml` is the source, and each deployment imports and releases it. After that the database is the source, and each release is exported to git as a backup.
- Voice clips stay static files. A new or changed line is silent until its clip is made, so the editor must show which lines are silent.
