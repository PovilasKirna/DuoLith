using System.Security.Cryptography;
using System.Text;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class ReleaseStoreTests : DatabaseTest
{
    private static readonly Word NewCoffee = new("kava", "a coffee");

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
    }

    [PostgresFact]
    public async Task NothingIsLiveBeforeTheFirstRelease()
    {
        Assert.Null(await FindLiveAsync());
        Assert.Null(await FindAsync(1));
        Assert.False(await MakeLiveAsync(1));
    }

    [PostgresFact]
    public async Task KeepsAReleaseAsItWasWhenTheDraftChanges()
    {
        Assert.Equal(new CourseReleased(1), await ReleaseAsync());
        await RewriteAsync("w-kava", NewCoffee);
        Assert.Equal(new CourseReleased(2), await ReleaseAsync());

        Assert.Equal(2, (await FindLiveAsync())!.Number);
        Assert.Equal(new Word("kava", "coffee"), (await FindAsync(1))!.Course.Lines[0].Content);
        Assert.Equal(NewCoffee, (await FindAsync(2))!.Course.Lines[0].Content);
    }

    [PostgresFact]
    public async Task ReleasingSeveralTimesAtOnceMakesOneVersion()
    {
        var results = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => ReleaseAsync()));

        Assert.Single(results, new CourseReleased(1));
        Assert.Equal(4, results.Count(result => result == new CourseUnchanged(1)));
    }

    [PostgresFact]
    public async Task TheHashCanBeCheckedAgainstTheStoredText()
    {
        await ReleaseAsync();

        var stored = await Database.QueryAsync<string>("SELECT content::text FROM course.releases");
        Assert.Equal(
            (await FindLiveAsync())!.ContentHash, Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(stored))));
    }

    [PostgresFact]
    public async Task AReleaseFromBeforeThereWasPracticeHasAllItsSteps()
    {
        await Database.ExecuteAsync(
            """
            INSERT INTO course.releases (number, released_at, content_hash, content) VALUES (1, now(), 'old', '{
              "levels": [{ "number": 1, "name": "First words", "topics": [
                { "id": "raides", "name": "", "translation": "", "grammar": "", "lessons": [["w-suo"]] }] }],
              "lines": [{ "id": "w-suo", "content": { "kind": "word", "text": "šuo", "translation": "dog" } }]
            }')
            """);

        var course = (await FindAsync(1))!.Course;

        Assert.Equal(
            ["raides-1", "raides-p1", "raides-r"], course.LessonsOf(course.FindTopic("raides")!).Select(step => step.Id));
    }

    [PostgresFact]
    public async Task GoingBackAddsToTheHistory()
    {
        await ReleaseAsync();
        await RewriteAsync("w-kava", NewCoffee);
        await ReleaseAsync();

        Assert.True(await MakeLiveAsync(1));

        Assert.Equal(1, (await FindLiveAsync())!.Number);
        Assert.NotNull(await FindAsync(2));
        Assert.Equal("1,2,1", await Database.QueryAsync<string>(
            "SELECT string_agg(release_number::text, ',' ORDER BY id) FROM course.release_activations"));
    }

    [PostgresFact]
    public async Task AReleaseRemembersWhatItWasMadeFrom()
    {
        await ReleaseAsync();
        await RewriteAsync("w-kava", NewCoffee);
        await ReleaseAsync();

        var source = await RunAsync<IReleaseStore, ReleaseSource?>(releases => releases.FindSourceAsync(1, default));
        Assert.Equal(
            CourseJson.Write(ReleaseSource.Of(SmallCourse.Create())), CourseJson.Write(source));
        var list = await RunAsync<IReleaseStore, IReadOnlyList<ReleaseSummary>>(releases => releases.ListAsync(default));
        Assert.Equal(
            [(2, 1, true), (1, SmallCourse.Create().Lines.Count, true)],
            list.Select(release => (release.Number, release.ChangedLines, release.IsByServer)));
    }

    [PostgresFact]
    public async Task AfterGoingBackALineStillKnowsWhichTextItHadInEachVersion()
    {
        await ReleaseAsync();
        await RewriteAsync("w-kava", NewCoffee);
        await ReleaseAsync();
        await MakeLiveAsync(1);
        await RewriteAsync("w-kava", new Word("kava", "coffee"));
        await RewriteAsync("p-skanu", new Phrase("Skanu!", "Yummy!", [], []));

        // It's the text of version 1 again, but not of version 2, which is the one before it.
        Assert.Equal(new CourseReleased(3), await ReleaseAsync());

        Assert.Equal("1,2,3", await Database.QueryAsync<string>(
            "SELECT string_agg(release_number::text, ',' ORDER BY release_number) FROM course.line_changes WHERE line_id = 'w-kava'"));
    }

    [PostgresFact]
    public async Task AReleaseFromBeforeSourcesWereKeptCanStillBeFollowed()
    {
        await ReleaseAsync();
        await Database.ExecuteAsync(
            """
            ALTER TABLE course.release_sources DISABLE TRIGGER release_sources_only_grow;
            DELETE FROM course.release_sources;
            """);
        await RewriteAsync("w-kava", NewCoffee);

        Assert.Equal(new CourseReleased(2), await ReleaseAsync());

        var list = await RunAsync<IReleaseStore, IReadOnlyList<ReleaseSummary>>(releases => releases.ListAsync(default));
        Assert.Equal([1, null], list.Select(release => release.ChangedLines));
    }

    [PostgresFact]
    public async Task NothingIsStoredWhenTheDraftHasChangedSinceItWasRead()
    {
        await ReleaseAsync();
        await RewriteAsync("w-kava", NewCoffee);
        var next = await RunAsync<ReviewRelease, NextRelease>(review => review.ExecuteAsync(default));
        var made = new NewRelease(
            next.Check.Course!, next.ContentHash!, next.Source, InsteadOf: 1, Note: null, By: null);
        await RewriteAsync("w-kava", new Word("kava", "some coffee"));

        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(made));

        await RewriteAsync("w-kava", NewCoffee);
        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(made with { InsteadOf = 7 }));
        Assert.Equal(new CourseReleased(2), await ReleaseAsync(made));
        Assert.Equal(new CourseUnchanged(2), await ReleaseAsync(made));
    }

    [PostgresFact]
    public async Task AReleaseRemembersANewSourceAlsoWhenLearnersGetTheSame()
    {
        await ReleaseAsync();
        var draft = SmallCourse.Create();
        var lexicon = draft.Lexicon with { CheckedByHand = [.. draft.Lexicon.CheckedByHand, "naujas"] };
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(draft with { Lexicon = lexicon }, default));

        Assert.Equal(new CourseReleased(2), await ReleaseAsync());

        Assert.Equal((await FindAsync(1))!.ContentHash, (await FindAsync(2))!.ContentHash);
        Assert.Equal(new CourseUnchanged(2), await ReleaseAsync());
    }

    [PostgresFact]
    public async Task ALineThatIsGoneCountsAsChanged()
    {
        await RunAsync<ICourseDraftStore>(drafts =>
            drafts.ReplaceAsync(SmallCourse.Create(new Line("w-suo", "planas", 0, new Word("kava", "dog"))), default));
        await ReleaseAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));

        await ReleaseAsync();

        Assert.Equal("w-suo", await Database.QueryAsync<string>(
            "SELECT string_agg(line_id, ',') FROM course.line_changes WHERE release_number = 2"));
    }

    [PostgresFact]
    public async Task TheLiveVersionCanBeMadeAgainWhateverTheDraftSays()
    {
        await ReleaseAsync();
        var live = (await FindAsync(1))!;
        var source = await RunAsync<IReleaseStore, ReleaseSource?>(releases => releases.FindSourceAsync(1, default));
        await RewriteAsync("w-kava", NewCoffee);
        // As better grammar rules would make it.
        var better = new NewRelease(live.Course, "another hash", source!, InsteadOf: 1, Note: null, By: null, IsFromDraft: false);

        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(better with { InsteadOf = 7 }));
        Assert.Equal(new CourseReleased(2), await ReleaseAsync(better));
    }

    [PostgresFact]
    public async Task ThePanelOnlyTakesOverTheCourseThatIsLive()
    {
        await ReleaseAsync();
        await RewriteAsync("w-kava", NewCoffee);
        await ReleaseAsync();

        Assert.False(await EditInPanelAsync());
        Assert.NotNull(await ImportAsync());

        await ReleaseAsync();
        Assert.True(await EditInPanelAsync());
        await RewriteAsync("w-kava", NewCoffee);
        Assert.Null(await ImportAsync());
        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Contains(draft.Lines, line => line.Content == NewCoffee);

        Task<DraftChanges?> ImportAsync() => RunAsync<ICourseDraftStore, DraftChanges?>(
            drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
    }

    [PostgresFact]
    public async Task AVersionFromBeforeSourcesWereKeptStaysAsItIs()
    {
        await ReleaseAsync();
        await Database.ExecuteAsync(
            """
            ALTER TABLE course.release_sources DISABLE TRIGGER USER;
            DELETE FROM course.release_sources;
            """);

        Assert.Equal(
            new CourseUnchanged(1),
            await RunAsync<ReleaseLiveAgain, ReleaseResult>(release => release.ExecuteAsync(default)));
    }

    [PostgresFact]
    public async Task TheLastVersionFromGitIsTheOneThatWasLiveWhenThePanelTookOver()
    {
        await ReleaseAsync();
        Assert.Null(await FindLastFromGitAsync());

        Assert.True(await EditInPanelAsync());
        await RewriteAsync("w-kava", NewCoffee);
        await ReleaseAsync();

        Assert.True(await EditInPanelAsync());
        Assert.Equal(1, await FindLastFromGitAsync());

        Task<int?> FindLastFromGitAsync() =>
            RunAsync<IReleaseStore, int?>(releases => releases.FindLastFromGitAsync(default));
    }

    [PostgresFact]
    public async Task GoingBackTwiceToTheSameVersionIsOnce()
    {
        await ReleaseAsync();
        var since = (await FindLiveAsync())!.Since;

        Assert.True(await MakeLiveAsync(1));

        Assert.Equal(since, (await FindLiveAsync())!.Since);
    }

    [PostgresFact]
    public async Task GoingBackWaitsForAReleaseThatIsBeingMade()
    {
        await ReleaseAsync();
        await using var source = NpgsqlDataSource.Create(Database.ConnectionString);
        await using var other = await source.OpenConnectionAsync();
        await using var release = await other.BeginTransactionAsync();
        await using var takeLock = new NpgsqlCommand("SELECT pg_advisory_xact_lock(7201002)", other);
        await takeLock.ExecuteNonQueryAsync();

        var goingBack = MakeLiveAsync(1);
        await Task.Delay(500);
        Assert.False(goingBack.IsCompleted);

        await release.CommitAsync();
        Assert.True(await goingBack);
    }

    [PostgresFact]
    public async Task TheDatabaseRefusesToChangeHistory()
    {
        await ReleaseAsync();

        foreach (var sql in (string[])
            [
                "UPDATE course.releases SET content = '{}'",
                "DELETE FROM course.release_activations",
                "TRUNCATE course.releases CASCADE",
                "UPDATE course.release_sources SET note = 'x'",
                "DELETE FROM course.line_changes",
                "UPDATE course.release_activations SET activated_at = now()",
            ])
        {
            var refused = await Assert.ThrowsAsync<PostgresException>(() => Database.ExecuteAsync(sql));
            Assert.Equal(PostgresErrorCodes.IntegrityConstraintViolation, refused.SqlState);
        }
    }

    private Task<bool> EditInPanelAsync() => RunAsync<IReleaseStore, bool>(
        releases => releases.EditInPanelAsync(ReleaseSource.Of(SmallCourse.Create()), default));

    private Task<ReleaseResult> ReleaseAsync() =>
        RunAsync<ReleaseCourse, ReleaseResult>(release => release.ExecuteAsync(default));

    private Task<ReleaseResult> ReleaseAsync(NewRelease made) =>
        RunAsync<IReleaseStore, ReleaseResult>(releases => releases.ReleaseAsync(made, default));

    private Task<bool> MakeLiveAsync(int number) =>
        RunAsync<MakeReleaseLive, bool>(make => make.ExecuteAsync(number, by: null, default));

    private Task<LiveRelease?> FindLiveAsync() =>
        RunAsync<IReleaseStore, LiveRelease?>(releases => releases.FindLiveAsync(default));

    private Task<Release?> FindAsync(int number) =>
        RunAsync<IReleaseStore, Release?>(releases => releases.FindAsync(number, default));
}
