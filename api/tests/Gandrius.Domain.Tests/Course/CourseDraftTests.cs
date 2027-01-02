using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Domain.Tests.Course;

public sealed class CourseDraftTests
{
    [Fact]
    public void AcceptsLessonsThatUseKnownLinesFromAnyTopic() =>
        Assert.Empty(Problems([Topic("a", ["w-1", "w-2"]), Topic("b", ["w-1"])], ["w-1", "w-2"]));

    [Fact]
    public void FindsAnUnknownLine() =>
        Assert.Equal(["a: lesson 2 uses unknown line w-9"], Problems([Topic("a", ["w-1"], ["w-9"])], ["w-1"]));

    [Fact]
    public void FindsALineThatALessonRepeats() =>
        Assert.Equal(["a: lesson 1 repeats line w-1"], Problems([Topic("a", ["w-1", "w-1"])], ["w-1"]));

    [Fact]
    public void FindsAnEmptyLesson() =>
        Assert.Equal(["a: lesson 2 is empty"], Problems([Topic("a", ["w-1"], [])], ["w-1"]));

    [Fact]
    public void AReleaseLeavesOutLinesThatWereTakenOutOrArentReadyYet()
    {
        var draft = Draft([Topic("a", ["w-1", "w-out", "w-new", "w-old"])], ["w-1", "w-out", "w-new", "w-old"]);
        draft.Lines[1].TakeOut(DateTimeOffset.UnixEpoch);
        draft.Lines[2].Hold(true);
        draft.Lines[3].Hold(true);
        var live = new Dictionary<string, LineContent> { ["w-out"] = new Word("a", "a"), ["w-old"] = new Word("live", "live") };

        var release = draft.ForRelease(live);

        Assert.Equal([["w-1", "w-old"]], release.Topics[0].Lessons);
        Assert.Equal(["w-1", "w-old"], release.Lines.Select(line => line.Id));
        Assert.Equal(live["w-old"], release.Lines[1].Content);
        Assert.Equal([["w-1", "w-new", "w-old"]], draft.WithoutTakenOut().Topics[0].Lessons);
    }

    [Fact]
    public void AReleaseHasTheLinesOfATopicInTheOrderOfTheFilesInGit()
    {
        var draft = Draft([Topic("a", ["w-1"]), Topic("b", ["w-3"])], ["w-1", "w-2", "w-3"]) with
        {
            Lines =
            [
                new Line("s-1", "a", 0, Talks.AtTheCafe),
                new Line("n-1", "a", 0, new Number("Trys.", "Three.", "3")),
                new Line("p-1", "a", 0, new Phrase("a", "a", [], [])),
                new Line("w-1", "a", 1, new Word("a", "a")),
                new Line("w-2", "a", 2, new Word("a", "a")),
                new Line("w-held", "a", 3, new Phrase("a", "a", [], [])),
                new Line("w-3", "b", 0, new Word("a", "a")),
            ],
        };
        draft.Lines[5].Hold(true);

        var release = draft.ForRelease(new Dictionary<string, LineContent> { ["w-held"] = new Word("a", "a") });

        Assert.Equal(["w-1", "w-2", "w-held", "p-1", "n-1", "s-1", "w-3"], release.Lines.Select(line => line.Id));
    }

    [Fact]
    public void ALineThatWasTakenOutIsGoneAlsoWhenItsTextIsntReady()
    {
        var draft = Draft([Topic("a", ["w-1", "w-2"])], ["w-1", "w-2"]);
        draft.Lines[1].Hold(true);
        draft.Lines[1].TakeOut(DateTimeOffset.UnixEpoch);
        var live = new Dictionary<string, LineContent> { ["w-2"] = new Word("live", "live") };

        Assert.Equal([["w-1"]], draft.ForRelease(live).Topics[0].Lessons);

        draft.Lines[1].BringBack();
        Assert.Equal(live["w-2"], draft.ForRelease(live).Lines[1].Content);
    }

    [Fact]
    public void ALessonWhoseLinesWereAllTakenOutIsEmpty()
    {
        var draft = Draft([Topic("a", ["w-1"], ["w-2"])], ["w-1", "w-2"]);
        draft.Lines[1].TakeOut(DateTimeOffset.UnixEpoch);

        Assert.Equal(["a: lesson 2 is empty"], draft.WithoutTakenOut().FindProblems().Select(problem => problem.ToString()));
    }

    [Fact]
    public void ANewTopicWaitsWhileOneOfItsLinesDoesOrALessonIsEmpty()
    {
        var draft = Draft([Topic("a", ["w-1"]), Topic("empty", [[]]), Topic("planned")], ["w-1", "w-2"]);
        draft.Lines[1].Hold(true);

        Assert.Equal(["a", "empty"], draft.FindWaitingTopics(new HashSet<string>()));
        Assert.Equal(["empty"], draft.FindWaitingTopics(new HashSet<string> { "a" }));
        Assert.Empty(draft.FindWaitingTopics(liveTopics: null));

        // Nobody has to finish a line that isn't in the course.
        draft.Lines[1].TakeOut(DateTimeOffset.UnixEpoch);
        Assert.Equal(["empty"], draft.FindWaitingTopics(new HashSet<string>()));
        draft.Lines[0].TakeOut(DateTimeOffset.UnixEpoch);
        Assert.Equal(["a", "empty"], draft.FindWaitingTopics(new HashSet<string>()));
    }

    [Fact]
    public void AReleaseHasNothingOfATopicThatWaits()
    {
        var draft = Draft([Topic("a", ["w-1", "w-2"]), Topic("b", ["w-3"])], ["w-1", "w-2"]) with
        {
            Lines = [new Line("w-1", "a", 0, ContentOf("w-1")), new Line("w-2", "a", 1, ContentOf("w-2")), new Line("w-3", "b", 0, ContentOf("w-3"))],
        };
        draft.Lines[1].Hold(true);

        var release = draft.ForRelease(new Dictionary<string, LineContent>(), new HashSet<string>());

        Assert.Equal(["b"], release.Topics.Select(topic => topic.Id));
        Assert.Equal(["w-3"], release.Lines.Select(line => line.Id));
    }

    [Fact]
    public void FindsRepeatedIds() =>
        Assert.Equal(
            ["w-1: repeated line id", "a: repeated topic id"],
            Problems([Topic("a", ["w-1"]), Topic("a", ["w-1"])], ["w-1", "w-1"]));

    [Fact]
    public void FindsIdsThatAreTooLongForProgress()
    {
        var (longest, tooLong) = (new string('a', 80), new string('b', 81));

        Assert.Empty(Problems([Topic(longest, [longest])], [longest]));
        Assert.Equal(
            [$"{tooLong}: id longer than 80 characters", $"{tooLong}: id longer than 80 characters"],
            Problems([Topic(tooLong, [tooLong])], [tooLong]));
        Assert.True(CourseId.IsValid(longest + "-1000"));
    }

    [Fact]
    public void AcceptsAListOfPhrasesForEachLessonAndAlsoAnEmptyOne() =>
        Assert.Empty(PracticeProblems(["p-1", "p-2"], []));

    [Fact]
    public void FindsAListOfPracticeTooFew() =>
        Assert.Equal(["a: 1 lists of Practice for 2 lessons"], PracticeProblems(["p-1"]));

    [Fact]
    public void FindsPracticeThatIsNoPhrase() =>
        Assert.Equal(
            ["a: Practice uses w-9, which isn't a phrase or a talk", "a: Practice uses p-9, which isn't a phrase or a talk"],
            PracticeProblems(["w-9"], ["p-9"]));

    [Fact]
    public void ATalkIsOnlyForPractice()
    {
        Assert.Empty(PracticeProblems(["p-1", "s-1"], ["s-2"]));
        Assert.Equal(
            ["a: lesson 1 uses the talk s-1, which can only be in Practice"],
            Problems([Topic("a", ["w-1", "s-1"])], ["w-1", "s-1"]));
    }

    [Fact]
    public void FindsPracticeThatWasThereBefore() =>
        Assert.Equal(
            ["a: Practice repeats line p-1", "a: Practice repeats line p-0"],
            PracticeProblems(["p-1"], ["p-1", "p-0"]));

    private static IEnumerable<string> PracticeProblems(params string[][] practice)
    {
        var topic = new Topic(
            "a", 1, 0, new TopicDescription("a", "a", "", "intro"), [["w-1", "p-0"], ["w-2"]], practice);
        return Problems([topic], ["w-1", "w-2", "w-9", "p-0", "p-1", "p-2", "s-1", "s-2"]);
    }

    private static IEnumerable<string> Problems(IReadOnlyList<Topic> topics, string[] lineIds) =>
        Draft(topics, lineIds).FindProblems().Select(problem => problem.ToString());

    private static CourseDraft Draft(IReadOnlyList<Topic> topics, string[] lineIds) => new(
        [new Level(1, "One")],
        topics,
        [.. lineIds.Select((id, i) => new Line(id, "a", i, ContentOf(id)))],
        CourseLexicon.Empty);

    private static LineContent ContentOf(string id) => id[0] switch
    {
        'p' => new Phrase(id, id, [], []),
        's' => Talks.AtTheCafe,
        _ => new Word(id, id),
    };

    private static Topic Topic(string id, params string[][] lessons) =>
        new(id, 1, 0, new TopicDescription(id, id, "", "intro"), lessons, []);
}
