using System.Security.Cryptography;
using System.Text;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>What the next release would be, if someone made it now.</summary>
public sealed class ReviewRelease(ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker)
{
    public async Task<NextRelease> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.FindLiveAsync(cancellationToken);
        var release = live is null ? null : await releases.FindAsync(live.Number, cancellationToken);
        var liveSource = live is null ? null : await releases.FindSourceAsync(live.Number, cancellationToken);
        var next = ReleaseSource.ForRelease(draft, release, liveSource);
        return new NextRelease(
            new ComparedDraft(draft, checker.Check(draft.WithoutTakenOut()), release),
            ReleaseSource.Of(next),
            checker.Check(next),
            live,
            liveSource,
            release is null ? [] : [.. GoneFrom(draft, release.Course)]);
    }

    private static IEnumerable<ComparedLine> GoneFrom(CourseDraft draft, ReleasedCourse live)
    {
        var topicOf = live.Levels.SelectMany(level => level.Topics)
            .SelectMany(topic => topic.Lessons.Concat(topic.Practice).SelectMany(ids => ids), (topic, id) => (topic, id))
            .DistinctBy(place => place.id)
            .ToDictionary(place => place.id, place => place.topic.Id);
        foreach (var line in live.Lines.ExceptBy(draft.Lines.Select(line => line.Id), line => line.Id))
        {
            var written = new Line(line.Id, topicOf.GetValueOrDefault(line.Id, ""), position: 0, line.Content);
            written.TakeOut(DateTimeOffset.UnixEpoch);
            yield return new ComparedLine(written, Finished: null, line.Content, Problems: []);
        }
    }
}

/// <param name="Compared">The whole draft next to what learners have, also with what waits.</param>
/// <param name="Source">Without what waits.</param>
/// <param name="Check">Of that, so its problems stop the release.</param>
/// <param name="Live">The release that it was compared with.</param>
/// <param name="Gone">Lines that learners have, and that nobody can bring back: an import has removed them from the draft.</param>
public sealed record NextRelease(
    ComparedDraft Compared,
    ReleaseSource Source,
    CourseCheck Check,
    LiveRelease? Live,
    ReleaseSource? LiveSource,
    IReadOnlyList<ComparedLine> Gone)
{
    /// <summary>Null when there are problems.</summary>
    public string? ContentHash { get; } = Check.Course is { } course ? CourseJson.HashOf(course) : null;

    /// <summary>Names all that goes out, also what learners don't see, such as the dictionary. Null when there are problems.</summary>
    public string? Seen => ContentHash is null
        ? null
        : Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(ContentHash + CourseJson.Write(Source))));

    /// <summary>The live version already says all of it.</summary>
    public bool IsSame => ContentHash is not null && ContentHash == Live?.ContentHash && Source.IsSameAs(LiveSource);
}
