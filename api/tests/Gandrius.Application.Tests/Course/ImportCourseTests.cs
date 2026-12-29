using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Shared;

namespace Gandrius.Application.Tests.Course;

public sealed class ImportCourseTests
{
    private readonly InMemoryDraftStore _drafts = new(new CourseDraft([], [], [], Lexicon.Empty));

    [Fact]
    public async Task ReplacesTheDraft()
    {
        var course = SmallCourse.Create();

        var result = await new ImportCourse(_drafts).ExecuteAsync(course, default);

        Assert.NotNull(result.Changes);
        Assert.Same(course, _drafts.Draft);
    }

    [Fact]
    public async Task RefusesARepeatedIdAndKeepsTheDraft()
    {
        var course = SmallCourse.Create(new Line("w-kava", "maistas", 4, new Word("kava", "coffee")));

        var result = await new ImportCourse(_drafts).ExecuteAsync(course, default);

        Assert.Null(result.Changes);
        Assert.Equal(["w-kava: repeated line id"], result.Problems.Select(problem => problem.ToString()));
        Assert.Empty(_drafts.Draft.Lines);
    }
}
