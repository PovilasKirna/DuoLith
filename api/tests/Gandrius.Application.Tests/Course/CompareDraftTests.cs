using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class CompareDraftTests
{
    [Fact]
    public async Task LinesComeInTheOrderOfThePath()
    {
        var draft = SmallCourse.Create(
            new Line("p-first", "maistas", 4, new Phrase("Kava.", "Coffee.", [], [])),
            new Line("w-spare", "maistas", 5, new Word("kava", "coffee")));
        draft.Topics[0].ArrangePractice([["p-first"], []]);

        var compared = await new CompareDraft(
            new InMemoryDraftStore(draft), new InMemoryReleaseStore(), new CourseChecker(new FakeGrammar()))
            .ExecuteAsync(CancellationToken.None);

        Assert.Equal(
            ["w-kava", "p-skanu", "p-first", "d-kava", "d-be-cukraus", "w-spare"],
            compared.Lines.Select(line => line.Written.Id));
        Assert.All(compared.Lines, line => Assert.Equal(LineChange.New, line.Change));
    }
}
