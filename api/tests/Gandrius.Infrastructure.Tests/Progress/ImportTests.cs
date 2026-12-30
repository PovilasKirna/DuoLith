using System.Collections.Immutable;
using Gandrius.Application.Progress;
using Gandrius.Domain.Progress;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Progress;

public sealed class ImportTests : ProgressTest
{
    private static readonly LearnerProgress FromBrowser = new(
        ImmutableDictionary<string, int>.Empty.Add("raides-1", 2).Add("a-lesson-from-long-ago", 1),
        ImmutableDictionary<DateOnly, int>.Empty.Add(Today.AddDays(-1), 25).Add(Today, 15),
        new Hearts(3, Now.AddMinutes(10)),
        ImmutableDictionary<string, ItemMemory>.Empty
            .Add("w-kate", new ItemMemory(3, Now.AddDays(3)))
            .Add("w-suo", new ItemMemory(0, DateTimeOffset.UnixEpoch)));

    private static readonly LearnerSettings Settings =
        new(30, SoundEffects: false, Haptics: true, new StartingPoint("family", 2));

    [PostgresFact]
    public async Task LaterEventsGoOnTopOfTheImport()
    {
        var learner = await FindLearnerAsync();

        var imported = await ImportAsync(learner, FromBrowser);
        var saved = await SaveAsync(learner, Answered("w-kate"), Finished("raides-1"));

        Assert.False(imported.IsRefused);
        Assert.Equal(1, imported.Saved.Revision);
        AssertSame(FromBrowser, imported.Saved.Progress);
        Assert.Equal(2, saved.Revision);
        Assert.Equal(Settings, saved.Settings);
        Assert.Equal(3, saved.Progress.LessonsDone["raides-1"]);
        Assert.Equal(20, saved.Progress.XpOn(Today));
        Assert.Equal(2, saved.Progress.StreakOn(Today));
        Assert.Equal(4, saved.Progress.Items["w-kate"].Strength);
        AssertSame(saved.Progress, (await ReadAsync(learner))!.Progress);
    }

    [PostgresFact]
    public async Task TheSameImportAgainReturnsTheProgressAndChangesNothing()
    {
        var (learner, id) = (await FindLearnerAsync(), Guid.NewGuid());

        await Task.WhenAll(ImportAsync(learner, FromBrowser, id), ImportAsync(learner, FromBrowser, id));
        var saved = await SaveAsync(learner, Finished("raides-1"));
        var again = await ImportAsync(learner, FromBrowser, id);

        Assert.False(again.IsRefused);
        Assert.Equal(2, again.Saved.Revision);
        AssertSame(saved.Progress, again.Saved.Progress);
    }

    [PostgresFact]
    public async Task ASecondImportOrOneAfterEventsIsRefused()
    {
        var (imported, started) = (await FindLearnerAsync(), await FindLearnerAsync());
        await ImportAsync(imported, LearnerProgress.Blank);
        await SaveAsync(started, Answered("w-kava"));

        foreach (var learner in new[] { imported, started })
        {
            var before = await ReadAsync(learner);
            var result = await ImportAsync(learner, FromBrowser);

            Assert.True(result.IsRefused);
            Assert.Equal(1, result.Saved.Revision);
            AssertSame(before!.Progress, (await ReadAsync(learner))!.Progress);
        }
    }

    [PostgresFact]
    public async Task TimesCanBeFromAnyTimeZone()
    {
        var learner = await FindLearnerAsync();
        var (nextHeart, due) = (Now.AddMinutes(10), Now.AddDays(3));
        var elsewhere = FromBrowser with
        {
            Hearts = new Hearts(3, nextHeart.ToOffset(TimeSpan.FromHours(2))),
            Items = FromBrowser.Items.SetItem("w-kate", new ItemMemory(3, due.ToOffset(TimeSpan.FromHours(-5)))),
        };

        await ImportAsync(learner, elsewhere);
        var saved = (await ReadAsync(learner))!.Progress;

        Assert.Equal(nextHeart, saved.Hearts.NextAt);
        Assert.Equal(due, saved.Items["w-kate"].DueAt);
    }

    [PostgresFact]
    public async Task AClockThatWasAheadGivesNothingInTheFuture()
    {
        var learner = await FindLearnerAsync();
        var ahead = new LearnerProgress(
            ImmutableDictionary<string, int>.Empty,
            ImmutableDictionary<DateOnly, int>.Empty.Add(Today, 10).Add(Today.AddDays(1), 20).Add(Today.AddDays(2), 30),
            new Hearts(4, Now.AddYears(1)),
            ImmutableDictionary<string, ItemMemory>.Empty.Add("w-kate", new ItemMemory(5, Now.AddYears(1))));

        var saved = (await ImportAsync(learner, ahead)).Saved.Progress;

        Assert.Equal([Today, Today.AddDays(1)], saved.XpByDay.Keys.Order());
        Assert.Equal(new Hearts(4, Now.AddMinutes(30)), saved.Hearts);
        Assert.Equal(Now.AddDays(16), saved.Items["w-kate"].DueAt);
        Assert.Equal("30 5", await Database.QueryAsync<string>(
            "SELECT concat(progress->'progress'->'xpByDay'->>'2026-12-31', ' ', progress->'progress'->'items'->'w-kate'->>'strength') FROM progress.imports"));
    }

    [PostgresFact]
    public async Task NothingIsImportedForSomeoneUnknown() =>
        Assert.Null(await RunAsync<ILearnerStore, ImportResult?>(learners =>
            learners.ImportAsync(Guid.NewGuid(), Check(FromBrowser, Guid.NewGuid()), Now, default)));

    private async Task<ImportResult> ImportAsync(Guid learner, LearnerProgress progress, Guid? id = null)
    {
        var import = Check(progress, id ?? Guid.NewGuid());
        var result = await RunAsync<ILearnerStore, ImportResult?>(learners =>
            learners.ImportAsync(learner, import, Now, default));
        Assert.NotNull(result);
        return result;
    }

    private static CheckedImport Check(LearnerProgress progress, Guid id)
    {
        Assert.True(CheckedImport.TryCheck(id, progress, Settings, out var import, out var problem), problem);
        return import;
    }
}
