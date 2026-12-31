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
        return new NextRelease(draft, ReleaseSource.Of(next), checker.Check(next), live, release, liveSource);
    }

    /// <summary>The whole draft next to what learners have, also with what waits.</summary>
    public ReleaseChanges Compare(NextRelease next)
    {
        var compared = new ComparedDraft(
            next.Draft, checker.CheckLines(next.Draft.WithoutTakenOut()), next.LiveRelease, next.LiveSource);
        return new ReleaseChanges(
            [
                .. compared.Lines.Select(line => new ReleaseLine(
                    line,
                    Waits: line.Change != LineChange.TakenOut
                        && (line.Written.IsHeld || compared.StateOf(line.Written.TopicId) == TopicState.Waiting))),
            ],
            next.LiveRelease is null ? [] : [.. GoneFrom(next.Draft, next.LiveRelease.Course)],
            next.LiveRelease is null ? [] : [.. TopicsOf(next.Draft, compared, next.LiveRelease.Course)],
            [.. next.Source.Lexicon.CheckedByHand.Except(next.LiveSource?.Lexicon.CheckedByHand ?? next.Source.Lexicon.CheckedByHand)]);
    }

    /// <summary>Before the first release, everything is new, and nobody has to be told.</summary>
    private static IEnumerable<TopicChange> TopicsOf(CourseDraft draft, ComparedDraft compared, ReleasedCourse live)
    {
        foreach (var topic in draft.Topics.Where(topic => topic.Lessons.Count > 0))
        {
            var plan = TopicPlan.Of(topic, draft.Topics);
            if (live.FindTopic(topic.Id) is not { } now)
            {
                yield return new TopicChange(topic.Id, plan, compared.StateOf(topic.Id), []);
            }
            else if (TopicDifference.Between(
                plan with { Name = now.Name, Translation = now.Translation, Grammar = now.Grammar }, plan, id => id) is { Count: > 0 } changes)
            {
                yield return new TopicChange(topic.Id, plan, TopicState.Live, changes);
            }
        }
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
            yield return new ComparedLine(written, Finished: null, line.Content, LiveWritten: null, Problems: []);
        }
    }
}

/// <param name="Draft">Also with what waits.</param>
/// <param name="Source">What the release is made from, so without what waits.</param>
/// <param name="Check">Of that. Its problems stop the release.</param>
/// <param name="Live">The version that it was compared with, which decides what a line that waits looks like.</param>
public sealed record NextRelease(
    CourseDraft Draft, ReleaseSource Source, CourseCheck Check, LiveRelease? Live, Release? LiveRelease, ReleaseSource? LiveSource)
{
    /// <summary>Null when there are problems.</summary>
    public string? ContentHash { get; } = Check.Course is { } course ? CourseJson.HashOf(course) : null;

    /// <summary>
    /// Names all that goes out, also what learners don't see, such as the dictionary, and the version that it was put next
    /// to. Null when there are problems.
    /// </summary>
    public string? Seen => ContentHash is null ? null : $"{Named(ContentHash)}-{Live?.Number ?? 0}";

    /// <summary>The live version already says all of it.</summary>
    public bool IsSame => ContentHash is not null && ContentHash == Live?.ContentHash && Source.IsSameAs(LiveSource);

    /// <summary>
    /// Whether this is what someone saw. Once it's live, it's also that for whoever saw it before, because the answer to
    /// their first try can have got lost.
    /// </summary>
    public bool WasSeenAs(string seen) =>
        seen == Seen || (IsSame && seen.StartsWith(Named(ContentHash!) + "-", StringComparison.Ordinal));

    private string Named(string contentHash) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(contentHash + CourseJson.Write(Source))));
}

/// <param name="Lines">In the order in which learners meet them, also the ones that didn't change.</param>
/// <param name="Topics">The ones that learners don't have yet, and the ones with another text.</param>
/// <param name="Gone">Lines that learners have, and that nobody can bring back: an import has removed them from the draft.</param>
/// <param name="NewWords">Words that someone allowed. They don't change what learners see.</param>
public sealed record ReleaseChanges(
    IReadOnlyList<ReleaseLine> Lines,
    IReadOnlyList<ComparedLine> Gone,
    IReadOnlyList<TopicChange> Topics,
    IReadOnlyList<string> NewWords);

/// <param name="Waits">The next release leaves it as it is: it isn't ready, or its new topic isn't.</param>
public sealed record ReleaseLine(ComparedLine Line, bool Waits);

/// <param name="Changes">What learners read now, and what they get. Empty for a new one.</param>
public sealed record TopicChange(string Id, TopicPlan Plan, TopicState State, IReadOnlyList<FieldChange> Changes);
