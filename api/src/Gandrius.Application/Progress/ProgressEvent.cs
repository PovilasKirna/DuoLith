using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

/// <summary>Something a learner did, as their browser wrote it down.</summary>
/// <param name="Id">Made by the browser, so that an event that arrives twice counts once.</param>
public abstract record ProgressEvent(Guid Id)
{
    public abstract DateTimeOffset At { get; }

    /// <summary>Null when the event can be saved.</summary>
    internal abstract string? FindProblem();

    /// <summary>The event with a time that can be trusted: one in the future becomes the moment it arrived.</summary>
    internal abstract ProgressEvent ArrivedAt(DateTimeOffset arrival);

    // The course may have dropped an item or lesson since, or be older than the browser's. So only the form counts.
    protected static string? FindProblem(string id, DateTimeOffset at) =>
        CourseId.IsValid(id) ? FindProblem(at) : "not an id of an item, a lesson or a practice";

    protected static string? FindProblem(DateTimeOffset at) =>
        at < DateTimeOffset.UnixEpoch ? "a time before 1970" : null;

    protected static string? FindVersionProblem(int? courseVersion) =>
        courseVersion < 1 ? "a version of the course below 1" : null;

    /// <summary>In whole milliseconds, as browsers count, because Postgres can't keep the smallest parts of a second.</summary>
    protected static DateTimeOffset Earliest(DateTimeOffset at, DateTimeOffset arrival) =>
        DateTimeOffset.FromUnixTimeMilliseconds((at < arrival ? at : arrival).ToUnixTimeMilliseconds());
}

/// <param name="Attempt">Null in events from before this was saved.</param>
/// <param name="LessonId">The step that it was in, or the kind of practice. Null in events from before this was saved.</param>
/// <param name="CourseVersion">
/// The version they had on the screen, which can be older than the live one. Null in events from before this was saved.
/// </param>
public sealed record ItemAnswered(
    Guid Id, Answer Answer, Attempt? Attempt = null, string? LessonId = null, int? CourseVersion = null)
    : ProgressEvent(Id)
{
    public override DateTimeOffset At => Answer.At;

    internal override string? FindProblem() =>
        FindProblem(Answer.ItemId, Answer.At)
        ?? (LessonId is null ? null : FindProblem(LessonId, Answer.At))
        ?? Attempt?.FindProblem()
        ?? FindVersionProblem(CourseVersion);

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) =>
        this with { Answer = Answer with { At = Earliest(Answer.At, arrival) } };
}

/// <summary>The learner said that they know a word, or took it back.</summary>
public sealed record KnownChanged(Guid Id, KnownChange Change) : ProgressEvent(Id)
{
    public override DateTimeOffset At => Change.At;

    internal override string? FindProblem() => FindProblem(Change.ItemId, At);

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) =>
        this with { Change = Change with { At = Earliest(At, arrival) } };
}

/// <summary>An answer in the placement test. It only shows what people try: the test costs no hearts and isn't practice.</summary>
/// <param name="CourseVersion">Null in events from before this was saved.</param>
public sealed record PlacementAnswered(
    Guid Id, string ItemId, bool IsRight, Attempt Attempt, DateTimeOffset AnsweredAt, int? CourseVersion = null)
    : ProgressEvent(Id)
{
    public override DateTimeOffset At => AnsweredAt;

    internal override string? FindProblem() =>
        FindProblem(ItemId, At) ?? Attempt.FindProblem() ?? FindVersionProblem(CourseVersion);

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) =>
        this with { AnsweredAt = Earliest(AnsweredAt, arrival) };
}

public sealed record LessonFinished(Guid Id, FinishedLesson Lesson) : ProgressEvent(Id)
{
    /// <summary>Far more than any step has.</summary>
    internal const int MaxParts = 100;

    public override DateTimeOffset At => Lesson.At;

    internal override string? FindProblem()
    {
        if (Lesson.Mistakes < 0)
        {
            return "a negative number of mistakes";
        }

        return FindProblem(Lesson.LessonId, Lesson.At)
            ?? (IsDayAt(Lesson.At) ? null : "a day that doesn't fit the time")
            ?? (HasPossiblePart() ? null : "an impossible lesson of a step");
    }

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival)
    {
        var at = Earliest(Lesson.At, arrival);
        return this with { Lesson = Lesson with { At = at, Day = IsDayAt(at) ? Lesson.Day : UtcDay(at) } };
    }

    /// <summary>Only the last lesson of a step can be the hard one.</summary>
    private bool HasPossiblePart() => (Lesson.Part, Lesson.Parts) switch
    {
        (null, null) => true,
        ({ } part, { } parts) =>
            !Lesson.IsPractice && part >= 1 && part <= parts && parts <= MaxParts && (part == parts || !Lesson.IsHard),
        _ => false,
    };

    /// <summary>Whether it's this day somewhere on earth: time zones go from 12 hours behind UTC to 14 ahead.</summary>
    private bool IsDayAt(DateTimeOffset at) => (Lesson.Day.DayNumber - UtcDay(at).DayNumber) switch
    {
        -1 => at.UtcDateTime.Hour < 12,
        0 => true,
        1 => at.UtcDateTime.Hour >= 10,
        _ => false,
    };

    private static DateOnly UtcDay(DateTimeOffset at) => DateOnly.FromDateTime(at.UtcDateTime);
}

/// <param name="Settings">All of them, so the last change counts and the ones before it don't matter.</param>
public sealed record SettingsChanged(Guid Id, LearnerSettings Settings, DateTimeOffset ChangedAt) : ProgressEvent(Id)
{
    public override DateTimeOffset At => ChangedAt;

    internal override string? FindProblem() => Settings.FindProblem() ?? FindProblem(At);

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) =>
        this with { ChangedAt = Earliest(ChangedAt, arrival) };
}
