using System.Collections.Immutable;
using Gandrius.Domain.Progress;

namespace Gandrius.Domain.Tests.Progress;

/// <summary>The streak between lessons. SharedCasesTests has the streak when a lesson ends.</summary>
public sealed class StreakTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);

    [Theory]
    [InlineData(new int[0], 0)]
    [InlineData(new[] { 0, 1, 2 }, 3)]
    [InlineData(new[] { 1, 2 }, 2)]
    [InlineData(new[] { 2, 3 }, 0)]
    [InlineData(new[] { 0, 2 }, 1)]
    public void YesterdayStillCountsUntilTodayIsOver(int[] daysAgo, int streak)
    {
        var progress = LearnerProgress.Blank with
        {
            XpByDay = daysAgo.ToImmutableDictionary(days => Today.AddDays(-days), _ => 10),
        };

        Assert.Equal(streak, progress.StreakOn(Today));
    }
}
