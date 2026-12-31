using Gandrius.Application.Checks;

namespace Gandrius.Application.Course;

/// <summary>
/// Says of many lines at once that they're ready. It only takes those whose text someone has marked as right, so nothing
/// that a machine wrote reaches a learner before a person has read it.
/// </summary>
public sealed class MarkReady(CompareDraft compare, ICheckStore checks, ICourseEditor editor)
{
    /// <param name="lines">As they were on the screen. One that has changed since then stays as it is.</param>
    /// <returns>How many of them are ready now, or null when there's no such topic.</returns>
    public async Task<int?> ExecuteAsync(string topicId, IReadOnlyList<LineEdit> lines, CancellationToken cancellationToken)
    {
        var compared = await compare.ExecuteAsync(cancellationToken);
        if (compared.Draft.Topics.All(topic => topic.Id != topicId))
        {
            return null;
        }

        // The newest check comes first, and is the one that counts.
        var right = (await checks.ListLatestAsync(cancellationToken))
            .Select(latest => latest.Check)
            .Where(check => check.Subject == CheckSubject.Text)
            .DistinctBy(check => (check.LineId, check.Hash))
            .Where(check => check.IsRight)
            .Select(check => (check.LineId, check.Hash))
            .ToHashSet();
        var able = compared.Lines
            .Where(line => line.Written.TopicId == topicId && line.Written.TakenOutAt is null)
            .Where(line => line.Problems.Count == 0 && right.Contains((line.Written.Id, line.TextHash)))
            .Select(line => line.Written.Id)
            .ToHashSet();
        return await editor.MarkReadyAsync(
            [.. lines.Where(line => able.Contains(line.LineId)).DistinctBy(line => line.LineId)], cancellationToken);
    }
}
