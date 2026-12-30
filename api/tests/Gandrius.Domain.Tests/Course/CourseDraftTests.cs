using Gandrius.Domain.Course;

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

    private static IEnumerable<string> Problems(IReadOnlyList<Topic> topics, string[] lineIds)
    {
        Line[] lines = [.. lineIds.Select((id, i) => new Line(id, "a", i, new Word(id, id)))];
        return new CourseDraft([new Level(1, "One")], topics, lines, CourseLexicon.Empty)
            .FindProblems().Select(problem => problem.ToString());
    }

    private static Topic Topic(string id, params string[][] lessons) =>
        new(id, 1, 0, new TopicDescription(id, id, "", "intro"), lessons);
}
