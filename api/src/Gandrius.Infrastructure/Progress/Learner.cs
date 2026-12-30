namespace Gandrius.Infrastructure.Progress;

/// <summary>Who has the progress, their settings, and the parts of their progress that are a single value.</summary>
internal sealed class Learner
{
    public required Guid Id { get; init; }

    public required byte[] GuestKeyHash { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset LastSeenAt { get; set; }

    public int Revision { get; set; }

    /// <summary>How many events the history has. The next one gets this number.</summary>
    public int EventCount { get; set; }

    public required int Hearts { get; set; }

    public DateTimeOffset? NextHeartAt { get; set; }

    public int DailyGoal { get; set; } = 20;

    public bool SoundEffects { get; set; } = true;

    public bool Haptics { get; set; } = true;

    /// <summary>From the first visit, like the level to start from. Null until the learner has answered.</summary>
    public string? LearningReason { get; set; }

    public int? StartLevel { get; set; }
}
