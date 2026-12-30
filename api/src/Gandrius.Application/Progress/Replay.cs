using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

public static class Replay
{
    /// <summary>By time. Events with the same time stay in the order they were in.</summary>
    public static IEnumerable<ProgressEvent> InOrder(this IEnumerable<ProgressEvent> events) =>
        events.OrderBy(next => next.At);

    /// <summary>What a learner has after these events. It changes nothing itself, so it can safely run again.</summary>
    /// <param name="courseOf">The course as it was when the lesson was saved.</param>
    public static ReplayedProgress After(
        this SavedProgress before, IEnumerable<ProgressEvent> events, Func<LessonFinished, ReleasedCourse> courseOf)
    {
        var (progress, settings, revision) = before;
        var xp = new Dictionary<Guid, int>();
        foreach (var next in events)
        {
            switch (next)
            {
                case ItemAnswered { Answer: var answer }:
                    progress = progress.After(answer);
                    break;
                case LessonFinished { Lesson: var lesson } finished:
                    (progress, var reward) = progress.After(lesson, courseOf(finished));
                    xp.Add(next.Id, reward.Xp);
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
