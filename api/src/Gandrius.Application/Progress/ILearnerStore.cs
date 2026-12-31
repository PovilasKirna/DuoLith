using Gandrius.Domain.Progress;

namespace Gandrius.Application.Progress;

public interface ILearnerStore
{
    Task<RememberedLearner?> FindAsync(GuestKey key, CancellationToken cancellationToken);

    /// <summary>
    /// Requests with the same key get the same learner, also when they come at once. Null for a key that has ended.
    /// </summary>
    Task<RememberedLearner?> CreateAsync(GuestKey key, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>
    /// Whether nothing of a guest with this ended key should come back: they were left out of an account, or erased.
    /// Otherwise, they have an account now.
    /// </summary>
    Task<bool> IsGoneAsync(GuestKey key, CancellationToken cancellationToken);

    /// <summary>False when the learner is gone, or has another stamp by now.</summary>
    Task<bool> IsStillValidAsync(RememberedLearner learner, CancellationToken cancellationToken);

    /// <summary>
    /// Marks guests as deleted. Everything saved for them stays, and a visit takes the mark away. People with an account are
    /// never marked for staying away.
    /// </summary>
    /// <returns>How many.</returns>
    Task<int> MarkGuestsNotSeenSinceAsync(DateTimeOffset time, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Notes that the learner was here, at most once a day.</summary>
    Task NoteVisitAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Returns null when there is no such learner.</summary>
    Task<SavedProgress?> FindProgressAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>
    /// The lines that they missed last, the newest first, each with their last wrong answer. Those from before answers were
    /// saved as text, or without any text, are left out.
    /// </summary>
    Task<IReadOnlyList<Mistake>> FindMistakesAsync(
        Guid learnerId, IReadOnlyCollection<string> itemIds, int count, CancellationToken cancellationToken);

    /// <summary>
    /// Saves all new events of the batch and what follows from them, or nothing. When one of them happened before an
    /// event that is already saved, everything is worked out again. Batches of one learner wait for each other. Returns
    /// null when the learner is gone, or has another stamp by now.
    /// </summary>
    Task<SavedProgress?> SaveAsync(RememberedLearner learner, EventBatch batch, CancellationToken cancellationToken);

    /// <summary>
    /// Takes over the progress when the learner has none yet. The same import again changes nothing. Returns null when
    /// the learner is gone, or has another stamp by now.
    /// </summary>
    Task<ImportResult?> ImportAsync(
        RememberedLearner learner, CheckedImport import, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <summary>What a browser's cookie says.</summary>
/// <param name="Stamp">A new stamp for the learner ends every cookie from before.</param>
public sealed record RememberedLearner(Guid Id, Guid Stamp);

/// <param name="IsRefused">The learner already had progress, or another import.</param>
public sealed record ImportResult(SavedProgress Saved, bool IsRefused);

/// <param name="Revision">Goes up with every change, so the browser can tell which of two answers is newer.</param>
public sealed record SavedProgress(LearnerProgress Progress, LearnerSettings Settings, int Revision);
