using Gandrius.Domain.Course;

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
    public void NumbersTheLessonsOfATopicAndEndsWithAReview()
    {
        var lessons = Course.LessonsOf(Course.FindTopic("raides")!).ToList();

        Assert.Equal(["raides-1", "raides-2", "raides-r"], lessons.Select(lesson => lesson.Id));
        Assert.Equal(["Lesson 1", "Lesson 2", "Review"], lessons.Select(lesson => lesson.Name));
        Assert.Equal(
            [LessonKind.New, LessonKind.New, LessonKind.Review], lessons.Select(lesson => lesson.Kind));
    }

    [Fact]
    public void AReviewHasEveryLineOfTheTopicOnce() =>
        Assert.Equal(["w-1", "p-1", "w-2"], Course.FindLesson("raides-r")!.LineIds);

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
    [InlineData("nothing-1")]
    public void HasNoOtherLessons(string id) => Assert.Null(Course.FindLesson(id));

    private static ReleasedTopic Topic(string id, params string[][] lessons) => new(id, id, id, "", lessons);

    private static ReleasedLine Word(string id) => new(id, new Word(id, id));
}
