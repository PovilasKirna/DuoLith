using Gandrius.Domain.Course;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

/// <summary>Something a learner did, as their browser wrote it down.</summary>
/// <param name="Id">Made by the browser, so that an event that arrives twice counts once.</param>
public abstract record ProgressEvent(Guid Id)
{
    /// <summary>Null when the event can be saved.</summary>
    internal abstract string? FindProblem();

    /// <summary>The event with a time that can be trusted: one in the future becomes the moment it arrived.</summary>
    internal abstract ProgressEvent ArrivedAt(DateTimeOffset arrival);

    // The course may have dropped an item or lesson since, or be older than the browser's. So only the form counts.
    protected static string? FindProblem(string id, DateTimeOffset at) =>
        CourseId.IsValid(id) ? FindProblem(at) : "not an id of an item, a lesson or a practice";

    protected static string? FindProblem(DateTimeOffset at) =>
        at < DateTimeOffset.UnixEpoch ? "a time before 1970" : null;

    /// <summary>In whole milliseconds, as browsers count, because Postgres can't keep the smallest parts of a second.</summary>
    protected static DateTimeOffset Earliest(DateTimeOffset at, DateTimeOffset arrival) =>
        DateTimeOffset.FromUnixTimeMilliseconds((at < arrival ? at : arrival).ToUnixTimeMilliseconds());
}

public sealed record ItemAnswered(Guid Id, Answer Answer) : ProgressEvent(Id)
{
    internal override string? FindProblem() => FindProblem(Answer.ItemId, Answer.At);

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) =>
        this with { Answer = Answer with { At = Earliest(Answer.At, arrival) } };
}

public sealed record LessonFinished(Guid Id, FinishedLesson Lesson) : ProgressEvent(Id)
{
    internal override string? FindProblem()
    {
        if (Lesson.Mistakes < 0)
        {
            return "a negative number of mistakes";
        }

        return FindProblem(Lesson.LessonId, Lesson.At)
            ?? (IsDayAt(Lesson.At) ? null : "a day that doesn't fit the time");
    }

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival)
    {
        var at = Earliest(Lesson.At, arrival);
        return this with { Lesson = Lesson with { At = at, Day = IsDayAt(at) ? Lesson.Day : UtcDay(at) } };
    }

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
public sealed record SettingsChanged(Guid Id, LearnerSettings Settings, DateTimeOffset At) : ProgressEvent(Id)
{
    private const int MaxDailyGoal = 1000;
    private const int MaxLevel = 100;

    internal override string? FindProblem()
    {
        if (Settings.DailyGoal is < 1 or > MaxDailyGoal)
        {
            return "an impossible daily goal";
        }

        return Settings.Start is { } start && (start.Level is < 1 or > MaxLevel || !CourseId.IsValid(start.Reason))
            ? "an impossible starting point"
            : FindProblem(At);
    }

    internal override ProgressEvent ArrivedAt(DateTimeOffset arrival) => this with { At = Earliest(At, arrival) };
}
