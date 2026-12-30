using Gandrius.Domain.Course;

namespace Gandrius.Application.Progress;

/// <param name="Events">Checked, and in the order in which they happened.</param>
/// <param name="Release">The version of the course that was live when they arrived.</param>
public sealed record EventBatch(IReadOnlyList<ProgressEvent> Events, Release Release, DateTimeOffset ArrivedAt)
{
    /// <summary>Applies the events that aren't known yet. It changes nothing itself, so it can safely run again.</summary>
    public BatchOutcome ApplyTo(SavedProgress before, IEnumerable<Guid> knownIds)
    {
        var (progress, settings, revision) = before;
        var seen = knownIds.ToHashSet();
        var applied = new List<AppliedEvent>();
        foreach (var next in Events.Where(next => seen.Add(next.Id)))
        {
            var xp = 0;
            switch (next)
            {
                case ItemAnswered { Answer: var answer }:
                    progress = progress.After(answer);
                    break;
                case LessonFinished { Lesson: var lesson }:
                    (progress, var reward) = progress.After(lesson, Release.Course);
                    xp = reward.Xp;
                    break;
                case SettingsChanged { Settings: var changed }:
                    settings = changed;
                    break;
            }

            applied.Add(new AppliedEvent(next, xp));
        }

        return new BatchOutcome(
            new SavedProgress(progress, settings, applied.Count > 0 ? revision + 1 : revision), applied);
    }
}

public sealed record AppliedEvent(ProgressEvent Event, int Xp);

/// <param name="Applied">Only the events that were new.</param>
public sealed record BatchOutcome(SavedProgress Saved, IReadOnlyList<AppliedEvent> Applied);
