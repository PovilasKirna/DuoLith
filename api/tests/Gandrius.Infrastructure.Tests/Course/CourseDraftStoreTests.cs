using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Infrastructure.Course.Import;
using Gandrius.Tests.Support;
using Npgsql;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class CourseDraftStoreTests : DatabaseTest
{
    [PostgresFact]
    public async Task ANewDatabaseHasAnEmptyDraft()
    {
        var draft = await LoadAsync();

        Assert.Empty(draft.Lines);
        Assert.Empty(draft.Lexicon.Verbs);
    }

    [PostgresFact]
    public async Task KeepsTheWholeRealCourse()
    {
        var course = CourseFiles.Read(RealCourse.Root);

        Assert.Equal(new DraftChanges(7 + 85 + 1046 + 1, 0, 0), await ReplaceAsync(course));

        AssertSame(course, await LoadAsync());
    }

    [PostgresFact]
    public async Task ImportingAgainChangesNothing()
    {
        await ReplaceAsync(CourseFiles.Read(RealCourse.Root));

        Assert.Equal(new DraftChanges(0, 0, 0), await ReplaceAsync(CourseFiles.Read(RealCourse.Root)));
    }

    [PostgresFact]
    public async Task ImportingSeveralTimesAtOnceAddsEverythingOnce()
    {
        var changes = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => ReplaceAsync(SmallCourse.Create())));

        Assert.Equal(1 + 2 + 4 + 1, changes.Sum(change => change!.Added));
        Assert.Equal(0, changes.Sum(change => change!.Changed + change.Removed));
        AssertSame(SmallCourse.Create(), await LoadAsync());
    }

    [PostgresFact]
    public async Task TouchesOnlyWhatDiffers()
    {
        await ReplaceAsync(SmallCourse.Create(new Line("w-old", "maistas", 4, new Word("sena", "old"))));
        var changed = SmallCourse.Create(new Line("w-new", "planas", 0, new Word("nauja", "new")));
        changed.Lines[0].Rewrite(new Word("kava", "a coffee"));
        changed.Topics[0].ArrangeLessons([["w-kava"]]);
        changed.Topics[0].ArrangePractice([["p-skanu"]]);

        Assert.Equal(new DraftChanges(Added: 1, Changed: 2, Removed: 1), await ReplaceAsync(changed));

        AssertSame(changed, await LoadAsync());
    }

    [PostgresFact]
    public async Task TheDatabaseRefusesANewId()
    {
        await ReplaceAsync(SmallCourse.Create());

        await AssertRefusedAsync(
            PostgresErrorCodes.IntegrityConstraintViolation, "UPDATE course.lines SET id = 'w-kita' WHERE id = 'w-kava'");
        await AssertRefusedAsync(
            PostgresErrorCodes.IntegrityConstraintViolation, "UPDATE course.topics SET id = 'kita' WHERE id = 'planas'");
        await Database.ExecuteAsync("UPDATE course.lines SET position = 9 WHERE id = 'w-kava'");
    }

    [PostgresFact]
    public async Task TheDatabaseRefusesARepeatedId()
    {
        await ReplaceAsync(SmallCourse.Create());

        await AssertRefusedAsync(
            PostgresErrorCodes.UniqueViolation,
            "INSERT INTO course.lines (id, topic_id, position, content) SELECT id, 'planas', 0, content FROM course.lines WHERE id = 'w-kava'");
    }

    private Task<CourseDraft> LoadAsync() =>
        RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));

    [PostgresFact]
    public async Task NothingReplacesADraftThatIsEditedInThePanel()
    {
        await ReplaceAsync(SmallCourse.Create());
        await StopImportsAsync();
        var since = await Database.QueryAsync<DateTime>("SELECT since FROM course.source");

        Assert.Null(await ReplaceAsync(SmallCourse.Create(new Line("w-new", "maistas", 4, new Word("nauja", "new")))));

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.DoesNotContain(draft.Lines, line => line.Id == "w-new");
        await StopImportsAsync();
        Assert.Equal(since, await Database.QueryAsync<DateTime>("SELECT since FROM course.source"));

        Task StopImportsAsync() =>
            RunAsync<ICourseDraftStore>(drafts => drafts.StopImportsAsync(DateTimeOffset.UtcNow, default));
    }

    private Task<DraftChanges?> ReplaceAsync(CourseDraft course) =>
        RunAsync<ICourseDraftStore, DraftChanges?>(drafts => drafts.ReplaceAsync(course, default));

    private async Task AssertRefusedAsync(string code, string sql) =>
        Assert.Equal(code, (await Assert.ThrowsAsync<PostgresException>(() => Database.ExecuteAsync(sql))).SqlState);

    private static void AssertSame(CourseDraft expected, CourseDraft actual)
    {
        Assert.Equal(expected.Levels.Select(CourseJson.Write), actual.Levels.Select(CourseJson.Write));
        Assert.Equal(expected.Topics.Select(CourseJson.Write), actual.Topics.Select(CourseJson.Write));
        Assert.Equal(expected.Lines.Select(Written), actual.Lines.Select(Written));
        Assert.Equal(CourseJson.Write(expected.Lexicon), CourseJson.Write(actual.Lexicon));
    }

    /// <summary>Without the version, which the database makes.</summary>
    private static string Written(Line line) =>
        $"{line.Id} {line.TopicId} {line.Position} {line.IsHeld} {line.TakenOutAt} {CourseJson.Write(line.Content)}";
}
