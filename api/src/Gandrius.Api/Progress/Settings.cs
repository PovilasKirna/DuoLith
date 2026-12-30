using Gandrius.Application.Progress;

namespace Gandrius.Api.Progress;

/// <param name="DailyGoal">In XP.</param>
/// <param name="Start">Null until the learner has answered the questions of the first visit.</param>
internal sealed record Settings(int DailyGoal, bool SoundEffects, bool Haptics, Start? Start)
{
    public LearnerSettings ToLearnerSettings() => new(
        DailyGoal, SoundEffects, Haptics, Start is { } start ? new StartingPoint(start.Reason, start.Level) : null);
}

/// <param name="Reason">Why they learn, such as "family".</param>
/// <param name="Level">The level they began with.</param>
internal sealed record Start(string Reason, int Level);
