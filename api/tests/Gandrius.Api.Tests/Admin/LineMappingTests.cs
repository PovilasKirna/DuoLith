using Gandrius.Api.Admin;
using Gandrius.Application.Course;
using Gandrius.Application.Recordings;
using Gandrius.Domain.Course;
using Gandrius.Domain.Grammar.Drills;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Admin;

public sealed class LineMappingTests
{
    public static TheoryData<string, LineContent> Finished => new()
    {
        { "Table", new FilledTable("gerti", "to drink", DrillForm.Present, ["geriu", "geri"], ["gerk", "gėrė"]) },
        { "Pair", new Pair("[Šunį] mato katė.", "The cat [sees] the dog.", "w-kate", "w-suo").Finish() },
        { "Number", new Number("Pusė keturių.", "Half past three.", "3:30").Finish() },
        { "Talk", Talks.AtTheCafe },
    };

    /// <summary>What such a line was before is only known the way a release has it, so finished.</summary>
    [Theory]
    [MemberData(nameof(Finished))]
    public void ALineThatTheDraftHasLostIsListedLikeAnyOther(string kind, LineContent content)
    {
        var written = new Line("t-gerti-prs", "maistas", position: 0, content);
        written.TakeOut(DateTimeOffset.UnixEpoch);
        var gone = new ComparedLine(written, Finished: null, content, LiveWritten: null, Problems: []);

        Assert.Equal(kind, $"{gone.ToLine([], new Dictionary<string, NewRecordings>()).Kind}");
    }

    [Fact]
    public void ATalkIsTheSameAfterItWasWrittenInThePanel()
    {
        Assert.True(Talks.AtTheCafe.ToWritten().TryRead(out var content));

        Assert.Equal(CourseJson.Write<LineContent>(Talks.AtTheCafe), CourseJson.Write(content));
    }

    [Theory]
    [InlineData(null, "Who?", "Ona")]
    [InlineData(1, null, null)]
    public void AQuestionNeedsOnlyItsOwnTexts(int? replyTo, string? question, string? answer)
    {
        Assert.True(With(new WrittenQuestion(["Ne."], replyTo, question, answer)).TryRead(out _));
        Assert.False(With(new WrittenQuestion([" "], replyTo, question, answer)).TryRead(out _));
        Assert.False(With(new WrittenQuestion(["Ne."], Question: question)).TryRead(out _));
        Assert.False(With(null!).TryRead(out _));

        static WrittenLine With(WrittenQuestion asked) =>
            ((WrittenTalk)Talks.AtTheCafe.ToWritten()) with { Questions = [asked] };
    }
}
