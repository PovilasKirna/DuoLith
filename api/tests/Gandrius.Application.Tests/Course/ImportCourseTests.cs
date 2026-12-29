using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class ImportCourseTests
{
    private readonly InMemoryDraftStore _drafts = new(new CourseDraft([], [], [], CourseLexicon.Empty));

    [Fact]
    public async Task ReplacesTheDraft()
    {
        var course = SmallCourse.Create();

        var result = await new ImportCourse(_drafts, new CourseChecker(new FakeGrammar())).ExecuteAsync(course, default);

        Assert.NotNull(result.Changes);
        Assert.Same(course, _drafts.Draft);
    }

    [Fact]
    public async Task NamesWhatIsWrongAndKeepsTheDraft()
    {
        var course = SmallCourse.Create(
            new Line("w-kava", "maistas", 4, new Word("kava", "coffee")),
            new Line("d-frame", "maistas", 5, new FramedDrill("Kava be cukraus.", "", "be", [])));

        var result = await new ImportCourse(_drafts, new CourseChecker(new FakeGrammar())).ExecuteAsync(course, default);

        Assert.Null(result.Changes);
        Assert.Equal(["w-kava: repeated line id", "d-frame: bad frame"], result.Problems.Select(problem => problem.ToString()));
        Assert.Empty(_drafts.Draft.Lines);
    }
}
