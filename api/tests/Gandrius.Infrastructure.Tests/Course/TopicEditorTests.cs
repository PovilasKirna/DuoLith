using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Infrastructure.Tests.Course;

public sealed class TopicEditorTests : DatabaseTest
{
    private static readonly TopicPlan Numbers = new("Skaičiai", "Numbers", "One to ten", 1, After: "maistas", Lessons: 2);

    public override async Task InitializeAsync()
    {
        await base.InitializeAsync();
        await RunAsync<ICourseDraftStore>(drafts => drafts.ReplaceAsync(SmallCourse.Create(), default));
    }

    [PostgresFact]
    public async Task ANewTopicStandsWhereItWasPut()
    {
        Assert.Equal("skaiciai", await AddAsync(Numbers));
        Assert.Equal("raides", await AddAsync(Numbers with { Name = "Raidės", After = null }));

        var draft = await LoadAsync();
        Assert.Equal(["raides", "maistas", "skaiciai", "planas"], draft.Topics.Select(topic => topic.Id));
        Assert.Equal([0, 1, 2, 3], draft.Topics.Select(topic => topic.Position));
        Assert.Equal([[], []], draft.Topics[2].Lessons);
        Assert.Equal(new TopicDescription("Skaičiai", "Numbers", "One to ten", "intro"), draft.Topics[2].Description);
        Assert.Equal(Numbers, TopicPlan.Of(draft.Topics[2], draft.Topics));
    }

    [PostgresFact]
    public async Task TheSameTopicIsMadeOnce()
    {
        await AddAsync(Numbers);

        Assert.Equal("skaiciai", await AddAsync(Numbers));

        Assert.Equal(3, (await LoadAsync()).Topics.Count);
        Assert.Equal(["TopicAdded"], await KindsAsync());
    }

    [PostgresTheory]
    [InlineData(1, "nothing")]
    [InlineData(2, null)]
    [InlineData(2, "maistas")]
    public async Task ATopicNeedsAPlaceThatIsThere(int level, string? after) =>
        Assert.Null(await AddAsync(Numbers with { Level = level, After = after }));

    [PostgresFact]
    public async Task ATopicThatLearnersDontHaveCanBeMovedAndGetMoreLessons()
    {
        await AddAsync(Numbers);
        var plan = new TopicPlan("Skaičiai nuo 1 iki 10", "One to ten", "", 1, After: null, Lessons: 3);

        Assert.Equal(TopicEditResult.Done, await ChangeAsync("skaiciai", Numbers, plan));

        var draft = await LoadAsync();
        Assert.Equal(["skaiciai", "maistas", "planas"], draft.Topics.Select(topic => topic.Id));
        Assert.Equal(plan, TopicPlan.Of(draft.Topics[0], draft.Topics));
        Assert.Equal(["TopicAdded", "TopicChanged"], await KindsAsync());
    }

    [PostgresFact]
    public async Task ALessonWithLinesStaysUntilTheyAreTakenOut()
    {
        await AddAsync(Numbers);
        var line = new NewLine("skaiciai", 2, IsPractice: false, new Word("vienas", "one"), IsHeld: true);
        var id = await RunAsync<ICourseEditor, string?>(editor => editor.AddAsync(line, CourseEdits.Editor, DateTimeOffset.UtcNow, default));
        var shorter = Numbers with { Lessons = 1 };
        Assert.Equal(TopicEditResult.NotPossible, await ChangeAsync("skaiciai", Numbers, shorter));

        var edit = await RunAsync<ICourseDraftStore, LineEdit>(drafts => drafts.EditOfAsync(id!));
        await RunAsync<ICourseEditor>(editor => editor.TakeOutAsync(edit, isOut: true, default));

        Assert.Equal(TopicEditResult.Done, await ChangeAsync("skaiciai", Numbers, shorter));
        Assert.Equal([[]], (await LoadAsync()).Topics[1].Lessons);
    }

    [PostgresFact]
    public async Task OnlyTheTextsOfATopicThatLearnersHaveCanChange()
    {
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
        var food = await PlanOfAsync("maistas");

        Assert.Equal(TopicEditResult.NotPossible, await ChangeAsync("maistas", food, food with { Lessons = 3 }));
        Assert.Equal(TopicEditResult.NotPossible, await ChangeAsync("maistas", food, food with { After = "planas" }));
        Assert.Equal(TopicEditResult.Done, await ChangeAsync("maistas", food, food with { Name = "Mano maistas" }));

        Assert.Equal(food with { Name = "Mano maistas" }, await PlanOfAsync("maistas"));
        Assert.Equal("kz1.7", (await LoadAsync()).Topics[0].Description.Source);
    }

    [PostgresFact]
    public async Task ClaudeCannotChangeATopicThatLearnersHave()
    {
        var food = await PlanOfAsync("maistas");
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));

        Assert.Equal(TopicEditResult.OnlyByAPerson, await RunAsync<ITopicEditor, TopicEditResult>(editor => editor.ChangeAsync(
            "maistas", food, food with { Name = "Mano maistas" }, CourseEdits.Claude, DateTimeOffset.UtcNow, default)));

        Assert.Equal(food, await PlanOfAsync("maistas"));
    }

    [PostgresFact]
    public async Task ATopicThatLearnersHaveHadStaysWhereItIsAfterGoingBack()
    {
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
        await AddAsync(Numbers);
        await RunAsync<ICourseEditor, string?>(editor => editor.AddAsync(
            new NewLine("skaiciai", 1, IsPractice: false, new Word("vienas", "one"), IsHeld: false),
            CourseEdits.Editor, DateTimeOffset.UtcNow, default));
        var one = Numbers with { Lessons = 1 };
        await ChangeAsync("skaiciai", Numbers, one);
        await RunAsync<ReleaseCourse>(release => release.ExecuteAsync(default));
        Assert.True(await RunAsync<IReleaseStore, bool>(releases => releases.MakeLiveAsync(1, by: null, default)));

        Assert.Equal(TopicEditResult.NotPossible, await ChangeAsync("skaiciai", one, one with { Lessons = 2 }));
        Assert.Equal(TopicEditResult.Done, await ChangeAsync("skaiciai", one, one with { Translation = "All numbers" }));
    }

    [PostgresFact]
    public async Task NobodyWritesOverSomeoneElse()
    {
        await AddAsync(Numbers);
        var (first, second) = (Numbers with { Translation = "The numbers" }, Numbers with { Translation = "All numbers" });
        await ChangeAsync("skaiciai", Numbers, first);

        Assert.Equal(TopicEditResult.ChangedSince, await ChangeAsync("skaiciai", Numbers, second));
        Assert.Equal(TopicEditResult.Done, await ChangeAsync("skaiciai", Numbers, first));
        Assert.Equal(TopicEditResult.NotFound, await ChangeAsync("nothing", Numbers, second));

        Assert.Equal(first, await PlanOfAsync("skaiciai"));
        Assert.Equal(["TopicAdded", "TopicChanged"], await KindsAsync());
    }

    private Task<string?> AddAsync(TopicPlan plan) =>
        RunAsync<ITopicEditor, string?>(editor => editor.AddAsync(plan, CourseEdits.Editor, DateTimeOffset.UtcNow, default));

    private Task<TopicEditResult> ChangeAsync(string id, TopicPlan seen, TopicPlan plan) =>
        RunAsync<ITopicEditor, TopicEditResult>(editor =>
            editor.ChangeAsync(id, seen, plan, CourseEdits.Editor, DateTimeOffset.UtcNow, default));

    private Task<CourseDraft> LoadAsync() =>
        RunAsync<ICourseDraftStore, CourseDraft>(drafts => drafts.LoadAsync(default));

    private async Task<TopicPlan> PlanOfAsync(string id)
    {
        var draft = await LoadAsync();
        return TopicPlan.Of(draft.Topics.Single(topic => topic.Id == id), draft.Topics);
    }

    private async Task<string[]> KindsAsync() =>
        (await Database.QueryAsync<string>("SELECT string_agg(kind, ' ' ORDER BY id) FROM admin.changes"))!.Split(' ');
}
