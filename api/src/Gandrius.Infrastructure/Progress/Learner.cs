using System.ComponentModel.DataAnnotations.Schema;
using Gandrius.Application.Progress;

namespace Gandrius.Infrastructure.Progress;

/// <summary>Who has the progress, their settings, and the parts of their progress that are a single value.</summary>
internal sealed class Learner
{
    public required Guid Id { get; init; }

    /// <summary>Null once the learner has an account, because the key ends then.</summary>
    public required byte[]? GuestKeyHash { get; set; }

    /// <summary>A cookie only counts with the same stamp.</summary>
    public required Guid Stamp { get; set; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset LastSeenAt { get; set; }

    /// <summary>Learners are never removed, only marked. Null for someone who is still here.</summary>
    public DateTimeOffset? DeletedAt { get; set; }

    /// <summary>
    /// For a guest who joined an account: its learner, who has a copy of the history. The guest is marked as deleted then.
    /// </summary>
    public Guid? JoinedId { get; set; }

    public int Revision { get; set; }

    /// <summary>The position that the next event of the history gets.</summary>
    public int EventCount { get; set; }

    /// <summary>
    /// When the last event of the history happened, or an import of a guest who joined arrived. An earlier event changes what
    /// came after it.
    /// </summary>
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

    public static Learner New(GuestKey? guestKey, DateTimeOffset now) => new()
    {
        Id = Guid.CreateVersion7(now),
        GuestKeyHash = guestKey?.Hash,
        Stamp = Guid.NewGuid(),
        CreatedAt = now.ToUniversalTime(),
        LastSeenAt = now.ToUniversalTime(),
        Hearts = Domain.Progress.Hearts.Full.Count,
        Settings = LearnerSettings.Default,
    };

    /// <summary>
    /// Brings back a guest who was marked as deleted. Someone with an account has to sign in for that. Otherwise a request
    /// that was on its way during the deletion would undo it.
    /// </summary>
    public void NoteVisit(DateTimeOffset at)
    {
        // The older of two requests can be the last to get here.
        var visit = at.ToUniversalTime();
        LastSeenAt = visit > LastSeenAt ? visit : LastSeenAt;
        DeletedAt = GuestKeyHash is null ? DeletedAt : null;
    }
}
