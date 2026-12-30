using Gandrius.Application.Course;

namespace Gandrius.Application.Progress;

/// <summary>Saves what a learner did and works out their progress. Sending the same events again changes nothing.</summary>
public sealed class SaveEvents(ILearnerStore learners, IReleaseStore releases, TimeProvider clock)
{
    /// <summary>Returns null when the learner is gone, or has another stamp by now.</summary>
    public async Task<SavedProgress?> ExecuteAsync(
        RememberedLearner learner, CheckedEvents events, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var live = await releases.FindLiveAsync(cancellationToken)
            ?? throw new InvalidOperationException("No course is live, so there is nothing to have progress in");
        var release = await releases.FindAsync(live.Number, cancellationToken)
            ?? throw new InvalidOperationException($"Release {live.Number} is live but missing");
        return await learners.SaveAsync(learner, new EventBatch(events, release, now), cancellationToken);
    }
}
