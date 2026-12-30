using System.ComponentModel.DataAnnotations.Schema;
using Gandrius.Application.Progress;

namespace Gandrius.Infrastructure.Progress;

/// <summary>Who has the progress, their settings, and the parts of their progress that are a single value.</summary>
internal sealed class Learner
{
    public required Guid Id { get; init; }

    public required byte[] GuestKeyHash { get; init; }

    /// <summary>A cookie only counts with the same stamp.</summary>
    public required Guid Stamp { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset LastSeenAt { get; set; }

    /// <summary>Learners are never removed, only marked. Null for someone who is still here.</summary>
    public DateTimeOffset? DeletedAt { get; set; }

    public int Revision { get; set; }

    /// <summary>How many events the history has. The next one gets this number.</summary>
    public int EventCount { get; set; }

    /// <summary>When the last event of the history happened. An earlier one changes what came after it.</summary>
    public DateTimeOffset? LastEventAt { get; set; }

    public required int Hearts { get; set; }

    public DateTimeOffset? NextHeartAt { get; set; }

    public int DailyGoal { get; private set; }

    public bool SoundEffects { get; private set; }

    public bool Haptics { get; private set; }

    /// <summary>Null, like the level, until the learner has answered the questions of the first visit.</summary>
    public string? LearningReason { get; private set; }

    public int? StartLevel { get; private set; }

    [NotMapped]
    public required LearnerSettings Settings
    {
        get => new(
            DailyGoal,
            SoundEffects,
            Haptics,
            StartingPoint.From(LearningReason, StartLevel));
        set => (DailyGoal, SoundEffects, Haptics, LearningReason, StartLevel) =
            (value.DailyGoal, value.SoundEffects, value.Haptics, value.Start?.Reason, value.Start?.Level);
    }
}
