using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

public static class Replay
{
    /// <summary>By time. Events with the same time stay in the order they were in.</summary>
    public static IEnumerable<ProgressEvent> InOrder(this IEnumerable<ProgressEvent> events) =>
        events.OrderBy(next => next.At);

    /// <summary>What a learner has after these events. It changes nothing itself, so it can safely run again.</summary>
    /// <param name="courseOf">The course as it was when the lesson was saved.</param>
    /// <param name="knownLater">The items of another browser's import, if it's from after this event.</param>
    public static ReplayedProgress After(
        this SavedProgress before,
        IEnumerable<ProgressEvent> events,
        Func<LessonFinished, ReleasedCourse> courseOf,
        Func<ProgressEvent, IReadOnlySet<string>?>? knownLater = null)
    {
        var (progress, settings, revision) = before;
        var xp = new Dictionary<Guid, int>();
        foreach (var next in events)
        {
            switch (next)
            {
                case ItemAnswered { Answer: var answer }:
                    progress = progress.After(answer, knownLater?.Invoke(next));
                    break;
                case LessonFinished { Lesson: var lesson } finished:
                    (progress, var reward) = progress.After(
                        lesson, courseOf(finished), keepsHearts: knownLater?.Invoke(next) is not null);
                    xp.Add(next.Id, reward.Xp);
                    break;
                case KnownChanged { Change: var change }:
                    progress = progress.After(change, knownLater?.Invoke(next));
                    break;
                case SettingsChanged { Settings: var changed }:
                    settings = changed;
                    break;
                case PlacementAnswered:
                    break; // Only shows what people try.
            }
        }

        return new ReplayedProgress(new SavedProgress(progress, settings, revision + 1), xp);
    }
}

/// <param name="Xp">What each finished lesson earned, by the id of its event.</param>
public sealed record ReplayedProgress(SavedProgress Saved, IReadOnlyDictionary<Guid, int> Xp);
