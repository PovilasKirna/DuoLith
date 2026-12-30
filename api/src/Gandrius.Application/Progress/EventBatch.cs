using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

/// <param name="release">The version of the course that was live when they arrived.</param>
public sealed class EventBatch(CheckedEvents events, Release release, DateTimeOffset arrivedAt)
{
    private readonly IReadOnlyList<ProgressEvent> _events = events.ArrivedAt(arrivedAt);

    public IEnumerable<Guid> Ids => _events.Select(next => next.Id);

    public Release Release { get; } = release;

    public DateTimeOffset ArrivedAt { get; } = arrivedAt;

    /// <summary>The events that aren't known yet, by time. None of them is later than the batch arrived.</summary>
    public IReadOnlyList<ProgressEvent> FindNew(IEnumerable<Guid> knownIds)
    {
        var seen = knownIds.ToHashSet();
        return [.. _events.Where(next => seen.Add(next.Id)).InOrder()];
    }
}
