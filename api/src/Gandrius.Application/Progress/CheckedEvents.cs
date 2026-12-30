using System.Diagnostics.CodeAnalysis;

namespace Gandrius.Application.Progress;

/// <summary>
/// Events that make sense, in the order in which they happened. One that doesn't refuses them all. That is known before
/// a learner is looked up, so events that make no sense never create one.
/// </summary>
public sealed class CheckedEvents
{
    public const int Max = 200;

    private readonly IReadOnlyList<ProgressEvent> _events;

    private CheckedEvents(IReadOnlyList<ProgressEvent> events) => _events = events;

    /// <param name="problem">For a developer: learners can't do anything about it.</param>
    public static bool TryCheck(
        IReadOnlyList<ProgressEvent> events,
        [NotNullWhen(true)] out CheckedEvents? checkedEvents,
        [NotNullWhen(false)] out string? problem)
    {
        problem = events.Count > Max
            ? $"more than {Max} events"
            : events.Select(next => next.FindProblem() is { } found ? $"event {next.Id} has {found}" : null)
                .FirstOrDefault(found => found is not null);
        checkedEvents = problem is null ? new CheckedEvents(events) : null;
        return problem is null;
    }

    internal IReadOnlyList<ProgressEvent> ArrivedAt(DateTimeOffset arrival) =>
        [.. _events.Select(next => next.ArrivedAt(arrival))];
}
