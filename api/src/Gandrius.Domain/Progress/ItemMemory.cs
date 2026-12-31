namespace Gandrius.Domain.Progress;

/// <summary>How well a learner knows an item, and when to review it.</summary>
/// <param name="Strength">From 0 to 9.</param>
/// <param name="KnownAt">
/// When the learner said that they know it, so that it doesn't come up in practice any more. Null when they didn't, or have
/// missed it since. The strength stays as it was, for when they take it back.
/// </param>
public sealed record ItemMemory(int Strength, DateTimeOffset DueAt, DateTimeOffset? KnownAt = null)
{
    /// <summary>Days until the next review after a right answer, by strength.</summary>
    private static readonly int[] DaysBetween = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256];

    /// <summary>It can wait 16 days.</summary>
    private const int Strong = 5;

    // An hour early, so that a review done at the same time each day is never a little too soon.
    private static readonly TimeSpan Early = TimeSpan.FromHours(1);

    public bool IsPossible => Strength >= 0 && Strength < DaysBetween.Length && DueAt >= DateTimeOffset.UnixEpoch
        && (KnownAt is null || KnownAt >= DateTimeOffset.UnixEpoch);

    /// <summary>Whether it comes up in practice.</summary>
    public bool IsReady(DateTimeOffset now) => KnownAt is null && DueAt <= now;

    /// <summary>No answer given by now can put off a review for longer.</summary>
    public static DateTimeOffset LatestDue(DateTimeOffset now) => now + TimeSpan.FromDays(DaysBetween[^1]);

    /// <summary>
    /// A strong item has to be due to get stronger: ten right answers in one evening don't show what someone knows in half
    /// a year.
    /// </summary>
    /// <param name="before">Null for an item the learner hasn't met.</param>
    internal static ItemMemory After(ItemMemory? before, Answer answer)
    {
        var known = before?.Strength ?? 0;
        if (!answer.IsRight)
        {
            return new ItemMemory(Math.Max(0, Math.Min(Strong, known) - 1), answer.At);
        }

        if (before is not null && known >= Strong && answer.At < before.DueAt)
        {
            return before;
        }

        var strength = Math.Min(DaysBetween.Length - 1, known + 1);
        return new ItemMemory(strength, answer.At + TimeSpan.FromDays(DaysBetween[strength]) - Early, before?.KnownAt);
    }

    /// <summary>
    /// The memory of two browsers together: the one that is due later. Which of them was right about knowing it can't be
    /// said, so it counts if either did, since the later time. The next miss takes it back.
    /// </summary>
    internal ItemMemory With(ItemMemory other) =>
        (other.DueAt > DueAt ? other : this) with
        {
            KnownAt = KnownAt is null || other.KnownAt > KnownAt ? other.KnownAt : KnownAt,
        };
}
