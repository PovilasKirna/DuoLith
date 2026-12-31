using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>What the next release would be, if someone made it now.</summary>
public sealed class ReviewRelease(ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker)
{
    public async Task<NextRelease> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.LoadLiveAsync(cancellationToken);
        var source = live is null ? null : await releases.FindSourceAsync(live.Number, cancellationToken);

        // The finished drills of an old release are still better than nothing: they only lose their rule.
        var written = source?.Lines.ToDictionary(line => line.Id, line => line.Content) ?? live.ContentsById();
        var next = draft.ForRelease(written);
        return new NextRelease(new ComparedDraft(draft, checker.Check(draft.WithoutTakenOut()), live), next, checker.Check(next));
    }
}

/// <param name="Compared">The whole draft next to what learners have, also with what waits.</param>
/// <param name="Draft">Without what waits.</param>
/// <param name="Check">Of that, so its problems stop the release.</param>
public sealed record NextRelease(ComparedDraft Compared, CourseDraft Draft, CourseCheck Check)
{
    /// <summary>Null when there are problems.</summary>
    public string? ContentHash { get; } = Check.Course is { } course ? CourseJson.HashOf(course) : null;
}
