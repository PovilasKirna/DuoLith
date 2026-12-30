using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

public interface ILearnerStore
{
    /// <summary>Requests with the same key get the same learner, also when they come at once.</summary>
    Task<Guid> FindOrCreateAsync(GuestKey key, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Returns null when there is no such learner.</summary>
    Task<SavedProgress?> FindProgressAsync(Guid learnerId, CancellationToken cancellationToken);
}

/// <param name="Revision">Goes up with every change, so the browser can tell which of two answers is newer.</param>
public sealed record SavedProgress(LearnerProgress Progress, int Revision);
