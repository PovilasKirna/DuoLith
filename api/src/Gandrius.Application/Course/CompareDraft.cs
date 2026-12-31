using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Puts the draft next to what learners have now, with everything that's wrong with it.</summary>
public sealed class CompareDraft(ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker)
{
    public async Task<ComparedDraft> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.LoadLiveAsync(cancellationToken);
        return new ComparedDraft(draft, checker.Check(draft.WithoutTakenOut()), live);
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
        var liveLines = live.ContentsById();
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
/// <param name="Problems">What's wrong with it. That stops a release, unless the line isn't ready yet anyway.</param>
public sealed record ComparedLine(
    Line Written, LineContent? Finished, LineContent? Live, IReadOnlyList<CourseProblem> Problems)
{
    public LineChange Change =>
        Written.TakenOutAt is not null ? Live is null ? LineChange.None : LineChange.TakenOut
        : Live is null ? LineChange.New
        : Finished is not null && CourseJson.Write(Finished) == CourseJson.Write(Live) ? LineChange.None
        : LineChange.Changed;
}

/// <summary>What the next release does to a line, once it's ready.</summary>
public enum LineChange
{
    None,
    New,
    Changed,
    TakenOut,
}
