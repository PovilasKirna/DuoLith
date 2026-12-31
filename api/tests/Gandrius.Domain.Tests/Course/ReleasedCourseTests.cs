using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Domain.Tests.Course;

public sealed class ReleasedCourseTests
{
    private static readonly ReleasedCourse Course = new(
        [
            new ReleasedLevel(1, "One", [Topic("raides", ["w-1", "p-1"], ["w-2", "w-1"]), Topic("labas", ["w-3"])]),
            new ReleasedLevel(2, "Two", [Topic("seima", ["w-20", "w-1"], ["w-21"])]),
        ],
        [.. Enumerable.Range(1, 21).Select(n => Word($"w-{n}")), new ReleasedLine("p-1", new Phrase("a", "a", [], []))]);

    [Fact]
    public void ListsTheStepsOfATopicInOrder() =>
        Assert.Equal(
            ["seima-1", "seima-p1", "seima-b", "seima-2", "seima-p2", "seima-r"],
            Course.LessonsOf(Course.FindTopic("seima")!).Select(lesson => lesson.Id));

    [Fact]
    public void ATopicTeachesTheLinesOfItsNewStepsOnce()
    {
        var topic = Topic("raides", ["w-1", "p-1"], ["w-2", "w-1"]) with { Practice = [["p-2"], []] };
        var course = new ReleasedCourse(
            [new ReleasedLevel(1, "One", [topic])],
            [Word("w-1"), Word("w-2"), Word("p-1"), Word("p-2")]);

        Assert.Equal(["w-1", "p-1", "w-2"], course.LinesTaughtIn(topic).Select(line => line.Id));
        Assert.Equal(["w-1", "p-1", "w-2", "p-2"], course.FindLesson("raides-r")!.LineIds);
    }

    [Fact]
    public void ALessonKnowsItsTopicAndLevel()
    {
        var lesson = Course.FindLesson("seima-1")!;

        Assert.Equal(("seima", 2), (lesson.TopicId, lesson.LevelNumber));
        Assert.Equal(lesson.LineIds, Course.LinesOf(lesson).Select(line => line.Id));
    }

    [Fact]
    public void WrongOptionsAreWordsFromTheTopicAndThenTheStartOfTheCourse()
    {
        var ids = Course.WrongOptionsFor(Course.FindLesson("seima-1")!).Select(line => line.Id);

        Assert.Equal(["w-21", .. Enumerable.Range(2, 13).Select(n => $"w-{n}")], ids);
    }

    [Theory]
    [InlineData("raides")]
    [InlineData("raides-0")]
    [InlineData("raides-3")]
    [InlineData("raides-p3")]
    [InlineData("raides-b")]
    [InlineData("nothing-1")]
    public void HasNoOtherLessons(string id) => Assert.Null(Course.FindLesson(id));

    private static ReleasedTopic Topic(string id, params string[][] lessons) => new(id, id, id, "", lessons);

    private static ReleasedLine Word(string id) => new(id, new Word(id, id));

    [Fact]
    public void ATableAPairAndANumberArePractisedAgainLikeADrill()
    {
        var topic = new ReleasedTopic("maistas", "Maistas", "Food", "", [["w-1", "t-1", "r-1", "n-1"]], [["p-1"]]);
        var course = new ReleasedCourse(
            [new ReleasedLevel(1, "One", [topic])],
            [
                new ReleasedLine("w-1", new Word("gerti", "to drink")),
                new ReleasedLine("p-1", new Phrase("Geriu.", "I drink.", [], [])),
                new ReleasedLine("t-1", new FilledTable("gerti", "to drink", DrillForm.Present, ["geriu", "geri", "geria", "geriame", "geriate"], ["gerk"])),
                new ReleasedLine("r-1", new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-1", "w-2").Finish()),
                new ReleasedLine("n-1", new Number("Pusė keturių.", "Half past three.", "3:30").Finish()),
            ]);

        Assert.Equal(["p-1", "t-1", "r-1", "n-1"], course.FindLesson("maistas-p1")!.LineIds);
    }
}
