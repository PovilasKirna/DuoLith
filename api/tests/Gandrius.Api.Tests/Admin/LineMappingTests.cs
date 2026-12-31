using Gandrius.Api.Admin;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;

namespace Gandrius.Api.Tests.Admin;

public sealed class LineMappingTests
{
    private static readonly FilledTable Gerti =
        new("gerti", "to drink", DrillForm.Present, ["geriu", "geri", "geria", "geriame", "geriate"], ["gerk", "gėrė"]);

    /// <summary>What such a line was before is only known the way a release has it, so finished.</summary>
    [Fact]
    public void ALineThatTheDraftHasLostIsListedLikeAnyOther()
    {
        var written = new Line("t-gerti-prs", "maistas", position: 0, Gerti);
        written.TakeOut(DateTimeOffset.UnixEpoch);
        var gone = new ComparedLine(written, Finished: null, Gerti, LiveWritten: null, Problems: []);

        var line = gone.ToLine([], new Dictionary<string, int>());

        Assert.Equal((AdminLineKind.Table, "gerti"), (line.Kind, line.Lt));
    }
}
