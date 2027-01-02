using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Application.Tests.Course;

public sealed class PreviewLineTests
{
    [Fact]
    public async Task OnlySaysWhatTheLineBreaks()
    {
        // The other line is wrong already, whatever happens to this one.
        var draft = SmallCourse.Create(new Line("w-typo", "maistas", 7, new Word("kaava", "coffee")));

        var fine = await TryAsync(draft, "w-kava", new Word("kava", "a coffee"));
        var broken = await TryAsync(draft, "p-skanu", new Word("skanu", "tasty"));

        Assert.Empty(fine.Problems);
        Assert.Equal(new Word("kava", "a coffee"), fine.Finished);
        Assert.Contains("maistas: Practice uses p-skanu, which isn't a phrase or a talk", broken.Problems.Select(problem => problem.Message));
    }

    [Fact]
    public async Task ANewLineIsTriedToo()
    {
        var draft = SmallCourse.Create();

        var tried = await TryAsync(draft, "d-new", new FramedDrill("Kava su {pienas:ins}.", "Coffee with milk.", "su", []));

        Assert.Equal("Kava su [pienas].", Assert.IsType<WrittenDrill>(tried.Finished).Text);
        Assert.DoesNotContain(draft.Lines, line => line.Id == "d-new");
    }

    private static Task<LineTry> TryAsync(CourseDraft draft, string id, LineContent content)
    {
        draft.Topics[0].ArrangeLessons([["w-kava"], ["d-kava", "d-be-cukraus"]]);
        draft.Topics[0].ArrangePractice([["p-skanu"], []]);
        return new PreviewLine(new InMemoryDraftStore(draft), new CourseChecker(new FakeGrammar("kaava")))
            .ExecuteAsync(id, content, CancellationToken.None);
    }
}
