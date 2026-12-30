namespace Gandrius.Application.Progress;

/// <summary>
/// Makes a learner for a guest key, and room for them: guests who haven't been here for a year are deleted at the same
/// time, so that nothing has to run on a schedule.
/// </summary>
public sealed class CreateGuest(ILearnerStore learners, TimeProvider clock)
{
    private const int MonthsKept = 12;

    public async Task<RememberedLearner> ExecuteAsync(GuestKey key, CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var learner = await learners.CreateAsync(key, now, cancellationToken);

        // A visit is noted at most once a day, so the last one can have been a day later than it says.
        await learners.DeleteNotSeenSinceAsync(now.AddMonths(-MonthsKept).AddDays(-1), cancellationToken);
        return learner;
    }
}
