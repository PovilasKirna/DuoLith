namespace Gandrius.Domain.Progress;

/// <param name="NextAt">When the next heart has grown back. Null when none are missing.</param>
public sealed record Hearts(int Count, DateTimeOffset? NextAt)
{
    private const int Max = 5;

    private static readonly TimeSpan GrowsBackIn = TimeSpan.FromMinutes(30);

    public static Hearts Full { get; } = new(Max, null);

    /// <summary>Gives back the hearts that have grown by now.</summary>
    public Hearts CatchUp(DateTimeOffset now)
    {
        if (Count >= Max)
        {
            return Full;
        }

        // A clock that was set back must not make the wait longer than one heart takes.
        var latest = now + GrowsBackIn;
        var next = NextAt < latest ? NextAt.Value : latest;
        var count = Count;
        while (count < Max && next <= now)
        {
            count++;
            next += GrowsBackIn;
        }

        return count == Max ? Full : new Hearts(count, next);
    }

    internal Hearts LoseOne(DateTimeOffset now)
    {
        var current = CatchUp(now);
        return new Hearts(Math.Max(0, current.Count - 1), current.NextAt ?? now + GrowsBackIn);
    }

    internal Hearts WinOne(DateTimeOffset now)
    {
        var current = CatchUp(now);
        return current.Count + 1 >= Max ? Full : current with { Count = current.Count + 1 };
    }
}
