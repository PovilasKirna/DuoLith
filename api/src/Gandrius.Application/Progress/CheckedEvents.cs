using System.Diagnostics.CodeAnalysis;

namespace Gandrius.Application.Progress;

/// <summary>
/// Events that make sense, in the order in which the browser sent them. One that doesn't refuses them all. That is known before
/// a learner is looked up, so events that make no sense never create one.
/// </summary>
public sealed class CheckedEvents
{
    public const int Max = 200;

    private readonly IReadOnlyList<ProgressEvent> _events;

    private CheckedEvents(IReadOnlyList<ProgressEvent> events) => _events = events;

    /// <param name="problem">For a developer: learners can't do anything about it.</param>
    public static bool TryCheck(
        IReadOnlyList<ProgressEvent?> events,
        [NotNullWhen(true)] out CheckedEvents? checkedEvents,
        [NotNullWhen(false)] out string? problem)
    {
        checkedEvents = null;
        problem = null;
        if (events.Count > Max)
        {
            problem = $"more than {Max} events";
            return false;
        }

        var good = new List<ProgressEvent>(events.Count);
        foreach (var next in events)
        {
            if (next is null || next.Id == Guid.Empty)
            {
                problem = $"event {good.Count + 1} is missing, or its id is";
                return false;
            }

            if (next.FindProblem() is { } found)
            {
                problem = $"event {next.Id} has {found}";
                return false;
            }

            good.Add(next);
        }

        checkedEvents = new CheckedEvents(good);
        return true;
    }

    internal IReadOnlyList<ProgressEvent> ArrivedAt(DateTimeOffset arrival) =>
        [.. _events.Select(next => next.ArrivedAt(arrival))];
}
