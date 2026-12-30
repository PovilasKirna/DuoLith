using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

/// <param name="DailyGoal">In XP.</param>
/// <param name="Haptics">Whether the phone vibrates.</param>
/// <param name="Start">Null until the learner has answered the questions of the first visit.</param>
public sealed record LearnerSettings(int DailyGoal, bool SoundEffects, bool Haptics, StartingPoint? Start)
{
    private const int MaxDailyGoal = 1000;
    private const int MaxLevel = 100;

    public static LearnerSettings Default { get; } = new(DailyGoal: 20, SoundEffects: true, Haptics: true, Start: null);

    /// <summary>Null when the settings can be saved.</summary>
    internal string? FindProblem()
    {
        if (DailyGoal is < 1 or > MaxDailyGoal)
        {
            return "an impossible daily goal";
        }

        return Start is { } start && (start.Level is < 1 or > MaxLevel || !CourseId.IsValid(start.Reason))
            ? "an impossible starting point"
            : null;
    }
}

/// <param name="Reason">Why they learn, as a short id such as "family".</param>
/// <param name="Level">The level of the course they began with.</param>
public sealed record StartingPoint(string Reason, int Level)
{
    public static StartingPoint? From(string? reason, int? level) =>
        reason is not null && level is not null ? new StartingPoint(reason, level.Value) : null;
}
