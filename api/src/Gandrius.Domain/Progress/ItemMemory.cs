namespace Gandrius.Domain.Progress;

/// <summary>How well a learner knows an item, and when to review it.</summary>
/// <param name="Strength">From 0 to 5. A later version can have written up to 9, which counts as 5.</param>
public sealed record ItemMemory(int Strength, DateTimeOffset DueAt)
{
    /// <summary>Days until the next review after a right answer, by strength.</summary>
    private static readonly int[] DaysBetween = [0, 1, 2, 4, 8, 16];

    // For when that later version runs next to this one, or we go back from it.
    private const int HighestLater = 9;
    private static readonly TimeSpan LongestLater = TimeSpan.FromDays(256);

    // An hour early, so that a review done at the same time each day is never a little too soon.
    private static readonly TimeSpan Early = TimeSpan.FromHours(1);

    public bool IsPossible => Strength is >= 0 and <= HighestLater && DueAt >= DateTimeOffset.UnixEpoch;

    /// <summary>No answer given by now can put off a review for longer, in a later version either.</summary>
    public static DateTimeOffset LatestDue(DateTimeOffset now) => now + LongestLater;

    /// <param name="before">Null for an item the learner hasn't met.</param>
    internal static ItemMemory After(ItemMemory? before, Answer answer)
    {
        var highest = DaysBetween.Length - 1;
        var strength = Math.Clamp(Math.Min(before?.Strength ?? 0, highest) + (answer.IsRight ? 1 : -1), 0, highest);
        var wait = answer.IsRight ? TimeSpan.FromDays(DaysBetween[strength]) - Early : TimeSpan.Zero;
        return new ItemMemory(strength, answer.At + wait);
    }
}
