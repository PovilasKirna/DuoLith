namespace Gandrius.Domain.Progress;

/// <param name="IsRepeat">The item was already answered in this lesson.</param>
public sealed record Answer(string ItemId, bool IsRight, bool IsPractice, bool IsRepeat, DateTimeOffset At);

/// <summary>"I know this" on the page of a word, or taking it back.</summary>
public sealed record KnownChange(string ItemId, bool IsKnown, DateTimeOffset At);

/// <param name="LessonId">Practice isn't a lesson of the course, so its id only says what kind of practice it was.</param>
/// <param name="Day">
/// The learner's calendar day when the lesson ended, as their browser saw it. The server can't work it out from
/// <paramref name="At"/>, because it doesn't know their time zone.
/// </param>
/// <param name="Part">Which lesson of the step it was, from 1. Null in practice, and from before steps had several.</param>
/// <param name="Parts">How many the step had when it was played.</param>
/// <param name="IsHard">The long one without help. A test always is.</param>
public sealed record FinishedLesson(
    string LessonId,
    bool IsPractice,
    int Mistakes,
    DateTimeOffset At,
    DateOnly Day,
    int? Part = null,
    int? Parts = null,
    bool IsHard = false)
{
    /// <summary>It was the last one then, whatever the course says by now.</summary>
    public bool FinishesStep => !IsPractice && (Part is null || Part >= Parts);

    /// <summary>Without a number it keeps the rules that it was played with, which had no gold.</summary>
    public bool CanTurnGold => FinishesStep && IsHard && Part is not null;
}
