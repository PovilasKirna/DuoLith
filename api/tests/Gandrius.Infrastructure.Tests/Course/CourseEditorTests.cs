using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class CourseEditorTests : DatabaseTest
{
    private static readonly Word NewCoffee = new("kava", "a coffee");
    private static readonly Word Tea = new("arbata", "tea");

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
    }

    [PostgresFact]
    public async Task ChangingALineIsInItsHistory()
    {
        Assert.Equal(EditResult.Done, await RewriteAsync(await EditOfAsync("w-kava"), NewCoffee));

        Assert.Equal(NewCoffee, (await FindAsync("w-kava")).Content);
        var change = Assert.Single(await ListEventsAsync("w-kava"));
        Assert.Equal((LineEventKind.Changed, new Word("kava", "coffee")), (change.Kind, change.Before));
        Assert.Equal([new FieldChange(LineField.English, "coffee", "a coffee")], change.Changes);
    }

    [PostgresFact]
    public async Task ALineHasTheNameOfItsEditorUntilAnImportReplacesIt()
    {
        await Database.QueryAsync<object>($"""
            WITH learner AS (INSERT INTO progress.learners (id, created_at, last_seen_at, revision, event_count, hearts, daily_goal, sound_effects, haptics)
                VALUES ('{CourseEdits.Editor}', now(), now(), 0, 0, 5, 20, true, true))
            INSERT INTO admin.members (learner_id, name, role, since) VALUES ('{CourseEdits.Editor}', 'Ona', 'Editor', now())
            """);
        await RewriteAsync(await EditOfAsync("w-kava"), NewCoffee);
        Assert.Equal("Ona", (await FindLastEditorsAsync())["w-kava"]);

        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));

        Assert.Empty(await FindLastEditorsAsync());

        Task<IReadOnlyDictionary<string, string>> FindLastEditorsAsync() =>
            RunAsync<ICourseEditor, IReadOnlyDictionary<string, string>>(editor => editor.FindLastEditorsAsync(default));
    }

    [PostgresFact]
    public async Task HoldingALineBackIsInItsHistory()
    {
        await RewriteAsync(await EditOfAsync("w-kava"), new Word("kava", "coffee"), isHeld: true);

        var change = Assert.Single(await ListEventsAsync("w-kava"));
        Assert.Equal([new FieldChange(LineField.Ready, "Yes", "Not yet")], change.Changes);
    }

    [PostgresFact]
    public async Task NobodyWritesOverSomeoneElse()
    {
        var (first, second) = (await EditOfAsync("w-kava"), await EditOfAsync("w-kava"));
        await RewriteAsync(first, NewCoffee);

        Assert.Equal(EditResult.ChangedSince, await RewriteAsync(second, new Word("kava", "the coffee")));

        Assert.Equal(NewCoffee, (await FindAsync("w-kava")).Content);
    }

    [PostgresFact]
    public async Task OnlyOneOfTwoAtTheSameTimeIsSaved()
    {
        var edit = await EditOfAsync("w-kava");

        var results = await Task.WhenAll(
            Enumerable.Range(0, 5).Select(number => RewriteAsync(edit, new Word("kava", $"coffee {number}"))));

        Assert.Single(results, EditResult.Done);
        Assert.Equal(4, results.Count(result => result == EditResult.ChangedSince));
    }

    [PostgresFact]
    public async Task SendingTheSameChangeAgainDoesNothing()
    {
        var edit = await EditOfAsync("w-kava");
        await RewriteAsync(edit, NewCoffee);

        Assert.Equal(EditResult.Done, await RewriteAsync(edit, NewCoffee));

        Assert.Single(await ListEventsAsync("w-kava"));
    }

    [PostgresFact]
    public async Task ALineThatWasTakenOutComesBackToItsPlace()
    {
        await RunAsync<ICourseEditor>(async editor => await editor.TakeOutAsync(await EditOfAsync("w-kava"), isOut: true, default));
        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal([["p-skanu"], ["d-kava", "d-be-cukraus"]], draft.WithoutTakenOut().Topics[0].Lessons);

        await RunAsync<ICourseEditor>(async editor => await editor.TakeOutAsync(await EditOfAsync("w-kava"), isOut: false, default));

        draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal([["w-kava", "p-skanu"], ["d-kava", "d-be-cukraus"]], draft.WithoutTakenOut().Topics[0].Lessons);
        Assert.Equal(
            [LineEventKind.BroughtBack, LineEventKind.TakenOut], (await ListEventsAsync("w-kava")).Select(change => change.Kind));
    }

    [PostgresFact]
    public async Task OnlyAPersonCanTakeOutALineThatLearnersHave()
    {
        // As someone sees it just before a release, which doesn't change the line.
        var edit = await EditOfAsync("w-kava");
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));

        Assert.Equal(EditResult.OnlyByAPerson, await TakeOutAsync(edit with { By = CourseEdits.Claude }));
        Assert.Null((await FindAsync("w-kava")).TakenOutAt);
        Assert.Equal(EditResult.Done, await TakeOutAsync(edit));

        Task<EditResult> TakeOutAsync(LineEdit by) =>
            RunAsync<ICourseEditor, EditResult>(editor => editor.TakeOutAsync(by, isOut: true, default));
    }

    [PostgresFact]
    public async Task ANewLineGoesToTheEndOfItsLesson()
    {
        Assert.Equal("1w-arbata", await AddAsync(new NewLine("maistas", 1, IsPractice: false, Tea, IsHeld: true)));

        // The same word again is another line. Its id has to be another one, also after the first was taken out.
        await RunAsync<ICourseEditor>(async editor => await editor.TakeOutAsync(await EditOfAsync("1w-arbata"), isOut: true, default));
        Assert.Equal("1w-arbata-2", await AddAsync(new NewLine("maistas", 1, IsPractice: false, Tea, IsHeld: false)));

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal(["w-kava", "p-skanu", "1w-arbata", "1w-arbata-2"], draft.Topics[0].Lessons[0]);
        var added = await FindAsync("1w-arbata");
        Assert.Equal(("maistas", 4, true), (added.TopicId, added.Position, added.IsHeld));
    }

    [PostgresFact]
    public async Task ANewPracticeSentenceGoesAfterItsLesson()
    {
        var id = await AddAsync(new NewLine("maistas", 2, IsPractice: true, new Phrase("Kava skani.", "Coffee is tasty.", [], []), IsHeld: false));

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal([[], [id!]], draft.Topics[0].Practice);
        Assert.Equal(2, draft.Topics[0].Lessons.Count);
    }

    [PostgresFact]
    public async Task AListOfLinesIsAddedInItsOrderAndWaits()
    {
        var coffee = new Word("kava", "coffee");
        PlacedLine[] lines =
        [
            new(1, IsPractice: false, coffee), // Lesson 1 has it already.
            new(2, IsPractice: false, coffee),
            new(1, IsPractice: false, Tea),
            new(1, IsPractice: true, new Phrase("Arbata skani.", "Tea is tasty.", [], [])),
            new(1, IsPractice: false, new FramedDrill("Su {arbata:ins}.", "With tea.", "su", [])),
        ];

        Assert.Equal([null, "1w-kava", "1w-arbata", "1p-arbata-skani", "1d-su-arbata"], await AddManyAsync("maistas", lines));

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        var added = draft.Lines.Where(line => line.TopicId == "maistas").OrderBy(line => line.Position).TakeLast(4).ToList();
        Assert.Equal(["1w-kava", "1w-arbata", "1p-arbata-skani", "1d-su-arbata"], added.Select(line => line.Id));
        Assert.All(added, line => Assert.True(line.IsHeld));
        Assert.Equal([["w-kava", "p-skanu", "1w-arbata", "1d-su-arbata"], ["d-kava", "d-be-cukraus", "1w-kava"]], draft.Topics[0].Lessons);
        Assert.Equal([["1p-arbata-skani"], []], draft.Topics[0].Practice);
        Assert.Equal(LineEventKind.Added, Assert.Single(await ListEventsAsync("1w-arbata")).Kind);

        // The answer got lost, so the same list comes again.
        Assert.Equal(new string?[lines.Length], await AddManyAsync("maistas", lines));
    }

    [PostgresFact]
    public async Task ManyLinesBecomeReadyButNotOneThatHasChangedSince()
    {
        await AddManyAsync("maistas", new(1, IsPractice: false, Tea), new(1, IsPractice: false, new Word("vanduo", "water")));
        var seen = new[] { await EditOfAsync("1w-arbata"), await EditOfAsync("1w-vanduo") };
        await RunAsync<ICourseEditor>(async editor =>
            await editor.RewriteAsync(seen[1], new Word("vanduo", "the water"), isHeld: true, default));

        // The second time, the answer to the first one got lost.
        for (var time = 0; time < 2; time++)
        {
            Assert.Equal(1, await RunAsync<ICourseEditor, int>(editor => editor.MarkReadyAsync(seen, default)));
        }

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal(["1w-vanduo"], draft.Lines.Where(line => line.IsHeld).Select(line => line.Id));
        Assert.Equal(
            [LineEventKind.Changed, LineEventKind.Added], (await ListEventsAsync("1w-arbata")).Select(each => each.Kind));
    }

    [PostgresFact]
    public async Task ALineThatWasTakenOutDoesNotComeBackWithAList()
    {
        await RunAsync<ICourseEditor>(async editor => await editor.TakeOutAsync(await EditOfAsync("w-kava"), isOut: true, default));

        Assert.Equal([null], await AddManyAsync("maistas", new PlacedLine(1, IsPractice: false, new Word("kava", "coffee"))));
    }

    [PostgresTheory]
    [InlineData("nothing", 1)]
    [InlineData("maistas", 3)]
    public async Task AListIsAddedAsAWholeOrNotAtAll(string topicId, int lesson)
    {
        Assert.Null(await AddManyAsync(topicId, new(1, IsPractice: false, Tea), new(lesson, IsPractice: false, Tea)));

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.DoesNotContain(draft.Lines, line => line.Content == Tea);
    }

    [PostgresTheory]
    [InlineData("nothing", 1)]
    [InlineData("maistas", 0)]
    [InlineData("maistas", 3)]
    [InlineData("planas", 1)]
    public async Task ANewLineNeedsALesson(string topicId, int lesson) =>
        Assert.Null(await AddAsync(new NewLine(topicId, lesson, IsPractice: false, Tea, IsHeld: false)));

    [PostgresFact]
    public async Task AWordIsAllowedOnce()
    {
        for (var i = 0; i < 2; i++)
        {
            await RunAsync<ICourseEditor>(editor =>
                editor.AllowWordAsync("Gandriukas", CourseEdits.Editor, DateTimeOffset.UtcNow, default));
        }

        var draft = await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));
        Assert.Equal(["skanu", "Gandriukas"], draft.Lexicon.CheckedByHand);
        Assert.Equal(1, await Database.QueryAsync<long>("SELECT count(*) FROM admin.changes WHERE kind = 'WordAllowed'"));
    }

    [PostgresFact]
    public async Task TheCourseComesFromGitAtFirst() =>
        Assert.Equal(CourseSource.Git, await RunAsync<ICourseEditor, CourseSource>(editor => editor.FindSourceAsync(default)));

    private Task<LineEdit> EditOfAsync(string id) =>
        RunAsync<ICourseDraftStore, LineEdit>(drafts => drafts.EditOfAsync(id));

    private Task<EditResult> RewriteAsync(LineEdit edit, LineContent content, bool isHeld = false) =>
        RunAsync<ICourseEditor, EditResult>(editor => editor.RewriteAsync(edit, content, isHeld, default));

    private Task<string?> AddAsync(NewLine line) =>
        RunAsync<ICourseEditor, string?>(editor => editor.AddAsync(line, CourseEdits.Editor, DateTimeOffset.UtcNow, default));

    private Task<IReadOnlyList<string?>?> AddManyAsync(string topicId, params PlacedLine[] lines) =>
        RunAsync<ICourseEditor, IReadOnlyList<string?>?>(editor =>
            editor.AddManyAsync(topicId, lines, CourseEdits.Editor, DateTimeOffset.UtcNow, default));

    private Task<IReadOnlyList<LineEvent>> ListEventsAsync(string id) =>
        RunAsync<ICourseEditor, IReadOnlyList<LineEvent>>(editor => editor.ListEventsAsync(id, default));

    private async Task<Line> FindAsync(string id) =>
        (await RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default))).Lines.Single(line => line.Id == id);
}
