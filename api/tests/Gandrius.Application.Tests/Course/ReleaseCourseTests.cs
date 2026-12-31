using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class ReleaseCourseTests
{
    private readonly InMemoryReleaseStore _releases = new();

    [Fact]
    public async Task ReleasesTheDraftWithItsDrillsFilledIn()
    {
        var result = await ReleaseAsync(SmallCourse.Create());

        Assert.Equal(new CourseReleased(1), result);
        var course = (await _releases.FindAsync(1, default))!.Course;
        Assert.Equal(["w-kava", "p-skanu", "d-kava", "d-be-cukraus"], course.Lines.Select(line => line.Id));
        Assert.Equal("Kava be [cukrus].", Assert.IsType<WrittenDrill>(course.Lines[3].Content).Text);
    }

    [Fact]
    public async Task LeavesOutTopicsWithoutLessons()
    {
        await ReleaseAsync(SmallCourse.Create());

        var course = (await _releases.FindAsync(1, default))!.Course;
        Assert.Equal(["maistas"], course.Levels.Single().Topics.Select(topic => topic.Id));
    }

    [Fact]
    public async Task RefusesWithEveryProblemAtOnce()
    {
        var draft = SmallCourse.Create(
            new Line("w-kava", "maistas", 4, new Word("kava", "coffee")),
            new Line("d-bad", "maistas", 5, new WrittenDrill("kav[a]", "coffee", [new DrillOption("ą", null)], "")),
            new Line("d-frame", "maistas", 6, new FramedDrill("Kava be cukraus.", "", "be", [])),
            new Line("w-typo", "maistas", 7, new Word("kaava", "coffee")));
        draft.Topics[0].ArrangeLessons([["w-nothing"]]);

        var refused = Assert.IsType<CourseRefused>(await ReleaseAsync(draft, new FakeGrammar("kaava")));

        Assert.Equal(
            [
                "w-kava: repeated line id",
                "maistas: lesson 1 uses unknown line w-nothing",
                "d-bad: answer missing from options",
                "d-frame: bad frame",
                "w-typo: not in the dictionary: kaava",
            ],
            refused.Problems.Select(problem => problem.ToString()));
        Assert.Null(await _releases.FindLiveAsync(default));
    }

    [Fact]
    public async Task ChecksAlternativesAndAcceptsWordsThatWereCheckedByHand()
    {
        // "Skanu" is an alternative answer; "skanu" is in the list of checked words.
        var refused = Assert.IsType<CourseRefused>(
            await ReleaseAsync(SmallCourse.Create(), new FakeGrammar("skanu", "Skanu")));

        Assert.Equal(["p-skanu: not in the dictionary: Skanu"], refused.Problems.Select(problem => problem.ToString()));
    }

    [Fact]
    public async Task ReleasesPracticeSentencesOfTaughtWordsInAnyForm()
    {
        var draft = SmallCourse.Create(Sentence("p-kava", "Kavos be cukrus!"));
        draft.Topics[0].ArrangePractice([[], ["p-kava"]]);

        Assert.Equal(new CourseReleased(1), await ReleaseAsync(draft));

        var course = (await _releases.FindAsync(1, default))!.Course;
        Assert.Equal([[], ["p-kava"]], course.Levels[0].Topics[0].Practice);
        Assert.Equal(["p-kava", "d-kava", "d-be-cukraus", "w-kava", "p-skanu"], course.FindLesson("maistas-p2")!.LineIds);
    }

    [Fact]
    public async Task AVerbIsOneWordInEveryTense()
    {
        var draft = SmallCourse.Create(
            new Line("w-gerti", "maistas", 8, new Word("gerti", "to drink")), Sentence("p-gere", "Gėrė."));
        draft.Topics[0].ArrangeLessons([["w-gerti"]]);
        draft.Topics[0].ArrangePractice([["p-gere"]]);

        Assert.Equal(new CourseReleased(1), await ReleaseAsync(draft));
    }

    [Fact]
    public async Task RefusesPracticeWithAWordThatIsTaughtLaterOrNever()
    {
        var draft = SmallCourse.Create(Sentence("p-early", "Kava be pieno."), Sentence("p-late", "Kava be pieno."));
        draft.Topics[0].ArrangePractice([["p-early"], ["p-late"]]);

        var refused = Assert.IsType<CourseRefused>(await ReleaseAsync(draft));

        Assert.Equal(
            [
                "p-early: not taught by lesson 1 of maistas: be",
                "p-early: not taught by lesson 1 of maistas: pieno",
                "p-late: not taught by lesson 2 of maistas: pieno",
            ],
            refused.Problems.Select(problem => problem.ToString()));
    }

    [Fact]
    public async Task MakesNoNewVersionWhenNothingChanged()
    {
        await ReleaseAsync(SmallCourse.Create());

        Assert.Equal(new CourseUnchanged(1), await ReleaseAsync(SmallCourse.Create()));
    }

    [Fact]
    public async Task EmptyListsOfPracticeChangeNothing()
    {
        await ReleaseAsync(SmallCourse.Create());
        var draft = SmallCourse.Create();
        draft.Topics[0].ArrangePractice([[], []]);

        Assert.Equal(new CourseUnchanged(1), await ReleaseAsync(draft));
    }

    [Fact]
    public async Task GoingBackKeepsLaterVersionsAndTheirNumbers()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        draft.Lines[0].Rewrite(new Word("kava", "a coffee"));
        await ReleaseAsync(draft);
        var goBack = new MakeReleaseLive(_releases);

        Assert.True(await goBack.ExecuteAsync(1, by: null, default));
        Assert.Equal(1, (await _releases.FindLiveAsync(default))!.Number);
        Assert.NotNull(await _releases.FindAsync(2, default));

        // The draft still differs from what is live now, so releasing it again is a new version.
        Assert.Equal(new CourseReleased(3), await ReleaseAsync(draft));
        Assert.False(await goBack.ExecuteAsync(9, by: null, default));
    }

    [Fact]
    public async Task NothingGoesOutThatNobodyHasSeen()
    {
        var draft = SmallCourse.Create();
        var seen = (await Review(draft).ExecuteAsync(default)).Seen!;
        draft.Lines[0].Rewrite(new Word("kava", "a coffee"));

        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(draft, seen));
        seen = (await Review(draft).ExecuteAsync(default)).Seen!;
        Assert.Equal(new CourseReleased(1), await ReleaseAsync(draft, seen));

        // The answer got lost, so it's asked again.
        Assert.Equal(new CourseUnchanged(1), await ReleaseAsync(draft, seen));
    }

    [Fact]
    public async Task WhatWasPutNextToAnotherVersionHasNotBeenSeen()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        draft.Lines[0].Rewrite(new Word("kava", "a coffee"));
        await ReleaseAsync(draft);
        draft.Lines[0].Rewrite(new Word("kava", "some coffee"));
        var seen = (await Review(draft).ExecuteAsync(default)).Seen!;

        await new MakeReleaseLive(_releases).ExecuteAsync(1, by: null, default);

        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(draft, seen));
    }

    [Fact]
    public async Task ADrillThatIsWrittenInAnotherWayIsAChangeAlsoWhenItLooksTheSame()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        var drill = draft.Lines.First(line => line.Content is FramedDrill);
        drill.Rewrite((await _releases.FindAsync(1, default))!.Course.FindLine(drill.Id)!.Content);

        var line = Assert.Single((await CompareAsync(draft)).Lines.Select(each => each.Line), line => line.Change != LineChange.None);

        Assert.Equal((drill.Id, LineChange.Changed), (line.Written.Id, line.Change));
        Assert.Contains(line.Differences, field => field.Field == LineField.Rule && field.After is null);
    }

    [Fact]
    public async Task ADrillThatWaitsKeepsItsRule()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        var drill = draft.Lines.First(line => line.Content is FramedDrill);
        var before = drill.Content;
        drill.Rewrite(new FramedDrill("Kava be {medus:gen}.", "Coffee without honey.", "be", []));
        drill.Hold(isHeld: true);
        draft.Lines[0].Rewrite(new Word("kava", "a coffee"));

        Assert.Equal(new CourseReleased(2), await ReleaseAsync(draft));

        var source = await _releases.FindSourceAsync(2, default);
        Assert.Equal(CourseJson.Write(before), CourseJson.Write(source!.Lines.Single(line => line.Id == drill.Id).Content));
    }

    [Fact]
    public async Task ADrillThatTheRulesCantFinishIsComparedAsItWasWritten()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        var drill = draft.Lines.First(line => line.Content is FramedDrill);
        drill.Rewrite((FramedDrill)drill.Content with { Frame = "Kava be cukraus." });

        var line = Assert.Single((await CompareAsync(draft)).Lines.Select(each => each.Line), line => line.Change != LineChange.None);

        Assert.Null(line.Finished);
        Assert.Equal(
            [new FieldChange(LineField.Lithuanian, "Kava be {cukrus:gen}.", "Kava be cukraus.")], line.Differences);
    }

    [Fact]
    public async Task ANewWordInTheDictionaryIsSomethingToSee()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        var before = await Review(draft).ExecuteAsync(default);
        Assert.True(before.IsSame);

        draft = draft with { Lexicon = draft.Lexicon with { CheckedByHand = [.. draft.Lexicon.CheckedByHand, "Rima"] } };

        var after = await Review(draft).ExecuteAsync(default);
        Assert.Equal((before.ContentHash, false), (after.ContentHash, after.IsSame));
        Assert.Equal(["Rima"], (await CompareAsync(draft)).NewWords);
        Assert.Equal(new CourseNotAsSeen(), await ReleaseAsync(draft, before.Seen!));
        Assert.Equal(new CourseReleased(2), await ReleaseAsync(draft, after.Seen!));
    }

    [Fact]
    public async Task ANewTopicIsLeftOutUntilAllOfItIsReady()
    {
        await ReleaseAsync(SmallCourse.Create());
        var draft = WithNumbers(["w-vienas"], []);
        draft.Lines[^1].Hold(isHeld: true);

        Assert.True((await Review(draft).ExecuteAsync(default)).IsSame);
        await AssertStateAsync(TopicState.Waiting);

        draft.Lines[^1].Hold(isHeld: false);
        await AssertStateAsync(TopicState.Waiting); // Its second lesson is still empty.

        draft.Topics[^1].ArrangeLessons([["w-vienas"]]);
        await AssertStateAsync(TopicState.Ready);
        Assert.Equal(new CourseReleased(2), await ReleaseAsync(draft));
        Assert.NotNull((await _releases.FindAsync(2, default))!.Course.FindTopic("skaiciai"));
        Assert.Empty((await CompareAsync(draft)).Topics);

        async Task AssertStateAsync(TopicState state)
        {
            var changes = await CompareAsync(draft);
            Assert.Equal(("skaiciai", state), Assert.Single(changes.Topics.Select(topic => (topic.Id, topic.State))));
            Assert.Equal(state == TopicState.Waiting, changes.Lines.Single(each => each.Line.Written.Id == "w-vienas").Waits);
        }
    }

    [Fact]
    public async Task ANewTopicThatIsReadyButHasAProblemStopsTheRelease()
    {
        await ReleaseAsync(SmallCourse.Create());

        var refused = Assert.IsType<CourseRefused>(
            await ReleaseAsync(WithNumbers(["w-vienas"]), new FakeGrammar("vienas")));

        Assert.Equal("w-vienas", refused.Problems[0].Id);
    }

    [Fact]
    public async Task AnotherNameOfATopicIsSomethingToSee()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        draft.Topics[0].Describe(draft.Topics[0].Description with { Translation = "Food and drink" });

        var topic = Assert.Single((await CompareAsync(draft)).Topics);

        Assert.Equal(("maistas", TopicState.Live), (topic.Id, topic.State));
        Assert.Equal([new FieldChange(LineField.English, "Food", "Food and drink")], topic.Changes);
        Assert.Equal(new CourseReleased(2), await ReleaseAsync(draft));
    }

    [Fact]
    public async Task ALineThatTheDraftHasLostIsAChangeToo()
    {
        await ReleaseAsync(SmallCourse.Create(new Line("w-suo", "planas", 0, new Word("šuo", "dog"))));

        var gone = Assert.Single((await CompareAsync(SmallCourse.Create())).Gone);

        Assert.Equal(("w-suo", LineChange.TakenOut), (gone.Written.Id, gone.Change));
    }

    [Fact]
    public async Task ReleasingTheLiveVersionAgainTakesNothingFromTheDraft()
    {
        var draft = SmallCourse.Create();
        await ReleaseAsync(draft);
        draft.Lines[0].Rewrite(new Word("kava", "a coffee"));

        Assert.Equal(new CourseUnchanged(1), await ReleaseLiveAgainAsync(new FakeGrammar()));

        var refused = Assert.IsType<CourseRefused>(await ReleaseLiveAgainAsync(new FakeGrammar("kava")));
        Assert.Equal("w-kava", refused.Problems[0].Id);

        Task<ReleaseResult> ReleaseLiveAgainAsync(ICourseGrammar grammar) =>
            new ReleaseLiveAgain(_releases, new CourseChecker(grammar)).ExecuteAsync(default);
    }

    [Fact]
    public async Task TheSameVersionCanBeMadeAgainFromItsSource()
    {
        await ReleaseAsync(SmallCourse.Create());
        var source = CourseJson.Read<ReleaseSource>(CourseJson.Write((await _releases.FindSourceAsync(1, default))!));

        Assert.Equal(new CourseUnchanged(1), await ReleaseAsync(source.ToDraft()));
    }

    /// <summary>The course with one more topic, whose only line is the last one.</summary>
    private static CourseDraft WithNumbers(params string[][] lessons)
    {
        var draft = SmallCourse.Create(new Line("w-vienas", "skaiciai", 0, new Word("vienas", "one")));
        return draft with
        {
            Topics =
            [
                .. draft.Topics,
                new Topic("skaiciai", 1, 2, new TopicDescription("Skaičiai", "Numbers", "", "intro"), lessons, []),
            ],
        };
    }

    private static Line Sentence(string id, string text) =>
        new(id, "maistas", 9, new Phrase(text, "", ["Something else."], []));

    private ReviewRelease Review(CourseDraft draft, ICourseGrammar? grammar = null) =>
        new(new InMemoryDraftStore(draft), _releases, new CourseChecker(grammar ?? new FakeGrammar()));

    private async Task<ReleaseChanges> CompareAsync(CourseDraft draft) =>
        Review(draft).Compare(await Review(draft).ExecuteAsync(default));

    private Task<ReleaseResult> ReleaseAsync(CourseDraft draft, ICourseGrammar? grammar = null) =>
        new ReleaseCourse(Review(draft, grammar), _releases).ExecuteAsync(default);

    private Task<ReleaseResult> ReleaseAsync(CourseDraft draft, string seen) =>
        new ReleaseCourse(Review(draft), _releases).ExecuteAsync(seen, "More words", Guid.NewGuid(), default);
}
