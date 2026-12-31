using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Puts the draft next to what learners have now, with everything that's wrong with it.</summary>
public sealed class CompareDraft(ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker)
{
    public async Task<ComparedDraft> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.FindLiveAsync(cancellationToken) is { } found
            ? await releases.FindAsync(found.Number, cancellationToken)
            : null;
        return new ComparedDraft(draft, checker.Check(draft), live);
    }
}

public sealed class ComparedDraft
{
    private readonly Dictionary<string, Line> _written;

    internal ComparedDraft(CourseDraft draft, CourseCheck check, Release? live)
    {
        Draft = draft;
        Problems = check.Problems;
        var finished = check.Lines.DistinctBy(line => line.Id).ToDictionary(line => line.Id, line => line.Content);
        var liveLines = live?.Course.Lines.ToDictionary(line => line.Id, line => line.Content) ?? [];
        var problems = check.Problems.ToLookup(problem => problem.Id);
        _written = draft.Lines.DistinctBy(line => line.Id).ToDictionary(line => line.Id);
        Lines = [.. InOrder(draft).Select(line => new ComparedLine(
            line,
            finished.GetValueOrDefault(line.Id),
            liveLines.GetValueOrDefault(line.Id),
            [.. problems[line.Id]]))];
    }

    public CourseDraft Draft { get; }

    /// <summary>In the order in which learners meet them. A line that no lesson uses comes at the end of its topic.</summary>
    public IReadOnlyList<ComparedLine> Lines { get; }

    /// <summary>Of lines and of topics.</summary>
    public IReadOnlyList<CourseProblem> Problems { get; }

    private IEnumerable<Line> InOrder(CourseDraft draft)
    {
        var ownLines = draft.Lines.ToLookup(line => line.TopicId, line => line.Id);
        return draft.Topics
            .SelectMany(topic => topic.Lessons.Index()
                .SelectMany(lesson => lesson.Item.Concat(topic.Practice.ElementAtOrDefault(lesson.Index) ?? []))
                .Concat(ownLines[topic.Id]))
            .Distinct()
            .Select(_written.GetValueOrDefault)
            .OfType<Line>();
    }
}

/// <param name="Written">As an editor writes it.</param>
/// <param name="Finished">With the endings filled in. Null when the grammar rules can't do that.</param>
/// <param name="Live">What learners have now. Null when they don't have it.</param>
/// <param name="Problems">What would stop a release.</param>
public sealed record ComparedLine(
    Line Written, LineContent? Finished, LineContent? Live, IReadOnlyList<CourseProblem> Problems)
{
    public LineChange Change =>
        Live is null ? LineChange.New
        : Finished is not null && CourseJson.Write(Finished) == CourseJson.Write(Live) ? LineChange.None
        : LineChange.Changed;
}

/// <summary>What the next release does to a line.</summary>
public enum LineChange
{
    None,
    New,
    Changed,
}
