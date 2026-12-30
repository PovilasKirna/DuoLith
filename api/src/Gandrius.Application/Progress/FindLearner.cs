namespace Gandrius.Application.Progress;

/// <summary>Finds the learner of a guest key, or creates one for a key that is new.</summary>
public sealed class FindLearner(ILearnerStore learners, TimeProvider clock)
{
    public Task<Guid> ExecuteAsync(GuestKey key, CancellationToken cancellationToken) =>
        learners.FindOrCreateAsync(key, clock.GetUtcNow(), cancellationToken);
}
