using System.Collections.Immutable;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Tests.Progress;

public sealed class CheckedImportTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);
    private static readonly DateTimeOffset Now = new(2026, 12, 29, 18, 30, 0, TimeSpan.Zero);

    public static TheoryData<LearnerProgress> Impossible =>
    [
        Blank with { LessonsDone = Blank.LessonsDone.Add("Not an id", 1) },
        Blank with { LessonsDone = Blank.LessonsDone.Add("raides-1", 0) },
        Blank with { LessonsDone = Enumerable.Range(0, 5001).ToImmutableDictionary(i => $"lesson-{i}", _ => 1) },
        Blank with { XpByDay = Blank.XpByDay.Add(Today, 0) },
        Blank with { XpByDay = Blank.XpByDay.Add(Today, 1_000_001) },
        Blank with { Hearts = new Hearts(-1, null) },
        Blank with { Hearts = new Hearts(6, null) },
        Blank with { Items = Blank.Items.Add("Not an id", new ItemMemory(1, Now)) },
        Blank with { Items = Blank.Items.Add("w-kate", new ItemMemory(10, Now)) },
        Blank with { Items = Blank.Items.Add("w-kate", new ItemMemory(-1, Now)) },
        Blank with { Items = Blank.Items.Add("w-kate", new ItemMemory(1, DateTimeOffset.MinValue)) },
        Blank with { PartsDone = Blank.PartsDone.Add("Not an id", 1) },
        Blank with { PartsDone = Blank.PartsDone.Add("raides-1", 0) },
        Blank with { PartsDone = Blank.PartsDone.Add("raides-1", 101) },
        Blank with { GoldAt = Blank.GoldAt.Add("Not an id", Now) },
    ];

    private static LearnerProgress Blank => LearnerProgress.Blank;

    [Theory]
    [MemberData(nameof(Impossible))]
    public void RefusesWhatNoBrowserCanHave(LearnerProgress progress) =>
        Assert.False(CheckedImport.TryCheck(Guid.NewGuid(), progress, LearnerSettings.Default, out _, out _));

    // Someone can have used a later version that knows more than five steps, before we went back to this one.
    [Fact]
    public void TakesAStrengthAndItsReviewFromALaterVersion()
    {
        var known = new ItemMemory(9, Now.AddDays(255));
        Assert.True(CheckedImport.TryCheck(
            Guid.NewGuid(), Blank with { Items = Blank.Items.Add("w-kate", known) }, LearnerSettings.Default, out var import, out _));

        Assert.Equal(known, import.ArrivedAt(Now, revision: 1).Progress.Items["w-kate"]);
    }

    [Fact]
    public void ChecksTheSettingsToo() =>
        Assert.False(CheckedImport.TryCheck(
            Guid.NewGuid(), Blank, LearnerSettings.Default with { DailyGoal = 0 }, out _, out _));

    [Fact]
    public void NeedsAnId() =>
        Assert.False(CheckedImport.TryCheck(Guid.Empty, Blank, LearnerSettings.Default, out _, out _));

    [Fact]
    public void TakesBlankProgress() =>
        Assert.True(CheckedImport.TryCheck(Guid.NewGuid(), Blank, LearnerSettings.Default, out _, out _));
}
