using Gandrius.Api.Claude;
using Gandrius.Application.Course;
using Gandrius.Domain.Course;
using Gandrius.Tests.Support;

namespace Gandrius.Api.Tests.Claude;

public sealed class ReleaseDetailsTests
{
    private static readonly CourseChecker Checker = new(new FakeGrammar());

    [Fact]
    public void BeforeTheFirstReleaseNoTopicIsLive()
    {
        var details = Review(SmallCourse.Create(), live: null);

        Assert.Equal(
            new TopicRelease("maistas", "Maistas", TopicState.Ready, New: 4, Changed: 0, TakenOut: 0, Waiting: 0, HasNewTexts: null),
            Assert.Single(details.Topics));
    }

    [Fact]
    public void ALineThatAnImportHasRemovedIsTakenOut()
    {
        var live = SmallCourse.Create();
        var draft = live with { Lines = [.. live.Lines.Where(line => line.Id != "p-skanu")] };

        var details = Review(draft, live);

        Assert.False(details.IsSame);
        Assert.Equal((TopicState.Live, 1), (Assert.Single(details.Topics).State, details.Topics[0].TakenOut));
    }

    [Fact]
    public void ATopicThatAnImportHasRemovedIsStillNamed()
    {
        var live = SmallCourse.Create();
        var draft = live with { Topics = [live.Topics[1]], Lines = [] };

        var topic = Assert.Single(Review(draft, live).Topics);

        Assert.Equal(("maistas", "Maistas", 4), (topic.Id, topic.Name, topic.TakenOut));
    }

    private static ReleaseDetails Review(CourseDraft draft, CourseDraft? live)
    {
        var course = live is null ? null : Checker.Check(live).Course;
        Assert.Equal(live is null, course is null);
        var next = new NextRelease(
            draft,
            ReleaseSource.Of(draft),
            Checker.Check(draft),
            course is null ? null : new LiveRelease(1, CourseJson.HashOf(course), DateTimeOffset.UnixEpoch),
            course is null ? null : new Release(1, DateTimeOffset.UnixEpoch, CourseJson.HashOf(course), course),
            live is null ? null : ReleaseSource.Of(live));
        // It only loads for a review of its own.
        return ReleaseDetails.Of(next, new ReviewRelease(drafts: null!, releases: null!, Checker).Compare(next));
    }
}
