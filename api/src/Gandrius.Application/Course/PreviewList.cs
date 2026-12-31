using Gandrius.Domain.Course;

namespace Gandrius.Application.Course;

/// <summary>Tries out many lines in the draft together, without keeping them. One can need a word that another teaches.</summary>
public sealed class PreviewList(ICourseDraftStore drafts, CourseChecker checker)
{
    /// <returns>What was found for each line, in the same order. Null when the topic or one of the lessons isn't there.</returns>
    public async Task<IReadOnlyList<PlacedTry>?> ExecuteAsync(
        string topicId, IReadOnlyList<PlacedLine> lines, CancellationToken cancellationToken)
    {
        var draft = await drafts.LoadAsync(cancellationToken);
        if (draft.Topics.FirstOrDefault(topic => topic.Id == topicId) is not { } topic || !topic.HasRoomFor(lines))
        {
            return null;
        }

        var contents = draft.Lines.ToDictionary(line => line.Id, line => line.Content);
        var isNew = topic.FindNew(lines, contents.GetValueOrDefault);
        var tried = lines.Index().Where(line => isNew[line.Index])
            .Select(line => (Line: line.Item, Id: IdOf(line.Index))).ToList();
        var check = checker.CheckLines(With(tried, draft.WithoutTakenOut(), topicId));

        var problems = check.Problems.ToLookup(problem => problem.Id);
        return
        [
            .. isNew.Select((each, index) => new PlacedTry(each, [.. problems[IdOf(index)]])),
        ];
    }

    /// <summary>Lines of the draft have ids that begin with their level or their kind, so none is like these.</summary>
    private static string IdOf(int index) => $"new-line-{index}";

    private static CourseDraft With(IReadOnlyList<(PlacedLine Line, string Id)> lines, CourseDraft draft, string topicId)
    {
        var before = draft.Topics.Single(topic => topic.Id == topicId);
        var after = new Topic(
            topicId, before.LevelNumber, before.Position, before.Description, before.Lessons, before.Practice);
        foreach (var (line, id) in lines)
        {
            after.Append(id, line.Lesson, line.IsPractice);
        }

        return draft with
        {
            Topics = [.. draft.Topics.Select(topic => topic == before ? after : topic)],
            Lines = [.. draft.Lines, .. lines.Select(line => new Line(line.Id, topicId, position: 0, line.Line.Content))],
        };
    }
}

/// <param name="IsNew">False when the lesson has this line already, so that it isn't added again.</param>
public sealed record PlacedTry(bool IsNew, IReadOnlyList<CourseProblem> Problems);
