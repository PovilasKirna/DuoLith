namespace Gandrius.Application.Progress;

/// <param name="DailyGoal">In XP.</param>
/// <param name="Haptics">Whether the phone vibrates.</param>
/// <param name="Start">Null until the learner has answered the questions of the first visit.</param>
public sealed record LearnerSettings(int DailyGoal, bool SoundEffects, bool Haptics, StartingPoint? Start)
{
    public static LearnerSettings Default { get; } = new(DailyGoal: 20, SoundEffects: true, Haptics: true, Start: null);
}

/// <param name="Reason">Why they learn, as a short id such as "family".</param>
/// <param name="Level">The level of the course they began with.</param>
public sealed record StartingPoint(string Reason, int Level);
