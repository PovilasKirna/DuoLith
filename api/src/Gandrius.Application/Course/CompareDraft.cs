using Gandrius.Application.Checks;
using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Puts the draft next to what learners have now, with everything that's wrong with it.</summary>
public sealed class CompareDraft(ICourseDraftStore drafts, IReleaseStore releases, CourseChecker checker)
{
    public async Task<ComparedDraft> ExecuteAsync(CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        var live = await releases.FindLiveAsync(cancellationToken);
        return new ComparedDraft(
            draft,
            checker.CheckLines(draft.WithoutTakenOut()),
            live is null ? null : await releases.FindAsync(live.Number, cancellationToken),
            live is null ? null : await releases.FindSourceAsync(live.Number, cancellationToken));
    }
}

public sealed class ComparedDraft
{
    private readonly Dictionary<string, Line> _written;
    private readonly IReadOnlySet<string>? _liveTopics;
    private readonly IReadOnlySet<string> _waitingTopics;

    internal ComparedDraft(CourseDraft draft, CheckedLines check, Release? live, ReleaseSource? liveSource)
    {
        Draft = draft;
        Problems = check.Problems;
        _liveTopics = live.TopicIds();
        _waitingTopics = draft.FindWaitingTopics(_liveTopics);
        var finished = check.Lines.DistinctBy(line => line.Id).ToDictionary(line => line.Id, line => line.Content);
        var liveLines = live.ContentsById();
        var liveWritten = liveSource?.Lines.ToDictionary(line => line.Id, line => line.Content);
        var problems = check.Problems.ToLookup(problem => problem.Id);
        _written = draft.Lines.DistinctBy(line => line.Id).ToDictionary(line => line.Id);
        Lines = [.. InOrder(draft).Select(line => new ComparedLine(
            line,
            finished.GetValueOrDefault(line.Id),
            liveLines.GetValueOrDefault(line.Id),
            liveWritten?.GetValueOrDefault(line.Id),
            [.. problems[line.Id]]))];
    }

    public CourseDraft Draft { get; }

    /// <summary>In the order in which learners meet them. A line that no lesson uses comes at the end of its topic.</summary>
    public IReadOnlyList<ComparedLine> Lines { get; }

    /// <summary>Of lines and of topics.</summary>
    public IReadOnlyList<CourseProblem> Problems { get; }

    public TopicState StateOf(string topicId) =>
        _liveTopics?.Contains(topicId) == true ? TopicState.Live
        : _waitingTopics.Contains(topicId) ? TopicState.Waiting
        : TopicState.Ready;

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
/// <param name="LiveWritten">What that was made from. Null when it's older than that is kept.</param>
/// <param name="Problems">What's wrong with it. That stops a release, unless the line isn't ready yet anyway.</param>
public sealed record ComparedLine(
    Line Written,
    LineContent? Finished,
    LineContent? Live,
    LineContent? LiveWritten,
    IReadOnlyList<CourseProblem> Problems)
{
    /// <summary>What someone reads who checks it: with the right ending, or with the gap when the rules can't fill it.</summary>
    public string Text => Finished?.Lithuanian.First() ?? Written.Content.ToWrittenText();

    /// <summary>What a check of the text names.</summary>
    public string TextHash => CheckedText.HashOf(Text, Written.Content.Translation, Written.Edition);

    private bool LooksTheSame => Finished is not null && CourseJson.Write(Finished) == CourseJson.Write(Live);

    private bool IsWrittenTheSame => LiveWritten is null || CourseJson.Write(LiveWritten) == CourseJson.Write(Written.Content);

    /// <summary>
    /// What learners have now, and what they get. When that's the same, or the rules can't finish it, what editors wrote.
    /// </summary>
    public IReadOnlyList<FieldChange> Differences =>
        Change != LineChange.Changed ? []
        : LooksTheSame || Finished is null ? LineDifference.Between(LiveWritten ?? Live, Written.Content)
        : LineDifference.Between(Live, Finished);

    public LineChange Change =>
        Written.TakenOutAt is not null ? Live is null ? LineChange.None : LineChange.TakenOut
        : Live is null ? LineChange.New
        : LooksTheSame && IsWrittenTheSame ? LineChange.None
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
