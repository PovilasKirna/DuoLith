namespace Gandrius.Domain.Progress;

/// <param name="IsRepeat">The item was already answered in this lesson.</param>
public sealed record Answer(string ItemId, bool IsRight, bool IsPractice, bool IsRepeat, DateTimeOffset At);

/// <param name="LessonId">Practice isn't a lesson of the course, so its id only says what kind of practice it was.</param>
/// <param name="Day">
/// The learner's calendar day when the lesson ended, as their browser saw it. The server can't work it out from
/// <paramref name="At"/>, because it doesn't know their time zone.
/// </param>
public sealed record FinishedLesson(string LessonId, bool IsPractice, int Mistakes, DateTimeOffset At, DateOnly Day);
