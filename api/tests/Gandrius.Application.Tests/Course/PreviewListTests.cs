using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class PreviewListTests
{
    [Fact]
    public async Task ASentenceCanUseAWordFromTheSameList()
    {
        var sentence = new PlacedLine(1, IsPractice: true, new Phrase("Arbata skani.", "Tea is tasty.", [], []));

        var alone = await TryAsync(sentence);
        var together = await TryAsync(
            new(1, false, new Word("arbata", "tea")), new(1, false, new Word("skani", "tasty")), sentence);

        Assert.Equal(
            ["not taught by lesson 1 of maistas: arbata", "not taught by lesson 1 of maistas: skani"],
            Assert.Single(alone!).Problems.Select(problem => problem.Message));
        Assert.All(together!, line => Assert.Equal((true, 0), (line.IsNew, line.Problems.Count)));
    }

    [Fact]
    public async Task EachLineHasItsOwnProblems()
    {
        var tried = await TryAsync(new(1, false, new Word("arbata", "tea")), new(2, false, new Word("kaava", "coffee")));

        Assert.Empty(tried![0].Problems);
        Assert.Equal("kaava", Assert.Single(tried[1].Problems).UnknownWord);
    }

    [Fact]
    public async Task WhatTheLessonHasAlreadyIsNotNew()
    {
        var coffee = new Word("kava", "a coffee");

        var tried = await TryAsync(
            new(1, false, coffee), new(2, false, coffee), new(2, false, coffee), new(1, false, new Phrase("kava", "coffee", [], [])));

        Assert.Equal([false, true, false, true], tried!.Select(line => line.IsNew));
    }

    /// <summary>Their text is the same: the verb.</summary>
    [Fact]
    public async Task ATableOfAnotherTimeIsNew()
    {
        var now = new PlacedLine(1, false, new Table("gerti", "to drink", "prs"));
        var then = new PlacedLine(1, false, new Table("gerti", "to drink", "pst"));

        var tried = await TryAsync(now, then, now);

        Assert.Equal([true, true, false], tried!.Select(line => line.IsNew));
    }

    [Theory]
    [InlineData("maistas", 3)]
    [InlineData("nothing", 1)]
    public async Task ThereHasToBeSuchALesson(string topicId, int lesson) =>
        Assert.Null(await PreviewOf(SmallCourse.Create())
            .ExecuteAsync(topicId, [new(lesson, false, new Word("arbata", "tea"))], CancellationToken.None));

    private static async Task<IReadOnlyList<PlacedTry>?> TryAsync(params PlacedLine[] lines)
    {
        var draft = SmallCourse.Create();
        draft.Topics[0].ArrangeLessons([["w-kava"], ["d-kava", "d-be-cukraus"]]);
        var tried = await PreviewOf(draft).ExecuteAsync("maistas", lines, CancellationToken.None);
        Assert.Equal(["w-kava"], draft.Topics[0].Lessons[0]);
        return tried;
    }

    private static PreviewList PreviewOf(CourseDraft draft) =>
        new(new InMemoryDraftStore(draft), new CourseChecker(new FakeGrammar("kaava")));
}
