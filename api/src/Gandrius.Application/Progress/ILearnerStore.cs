using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

public interface ILearnerStore
{
    Task<Guid?> FindAsync(GuestKey key, CancellationToken cancellationToken);

    /// <summary>Requests with the same key get the same learner, also when they come at once.</summary>
    Task<Guid> CreateAsync(GuestKey key, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Deletes learners with everything saved for them.</summary>
    /// <returns>How many.</returns>
    Task<int> DeleteNotSeenSinceAsync(DateTimeOffset time, CancellationToken cancellationToken);

    /// <summary>Notes that the learner was here, at most once a day.</summary>
    Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Returns null when there is no such learner.</summary>
    Task<SavedProgress?> FindProgressAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>
    /// Saves all new events of the batch and what follows from them, or nothing. When one of them happened before an
    /// event that is already saved, everything is worked out again. Batches of one learner wait for each other. Returns null when there is no such learner.
    /// </summary>
    Task<SavedProgress?> SaveAsync(Guid learnerId, EventBatch batch, CancellationToken cancellationToken);

    /// <summary>
    /// Takes over the progress when the learner has none yet. The same import again changes nothing. Returns null when
    /// there is no such learner.
    /// </summary>
    Task<ImportResult?> ImportAsync(
        Guid learnerId, CheckedImport import, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <param name="IsRefused">The learner already had progress, or another import.</param>
public sealed record ImportResult(SavedProgress Saved, bool IsRefused);

/// <param name="Revision">Goes up with every change, so the browser can tell which of two answers is newer.</param>
public sealed record SavedProgress(LearnerProgress Progress, LearnerSettings Settings, int Revision);
