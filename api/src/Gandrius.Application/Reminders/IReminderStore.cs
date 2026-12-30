using Gandrius.Domain.Progress;

namespace Gandrius.Application.Reminders;

public interface IReminderStore
{
    /// <summary>Everyone who has this email switched on, without deleted accounts.</summary>
    Task<IReadOnlyList<Recipient>> FindRecipientsAsync(EmailKind kind, CancellationToken cancellationToken);

    /// <summary>By the learner's own calendar day.</summary>
    Task<IReadOnlyDictionary<DateOnly, int>> FindXpByDayAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>How well they know each item, also the ones that aren't in the course any more.</summary>
    Task<IReadOnlyDictionary<string, ItemMemory>> FindMemoriesAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>
    /// Items answered for the first time in this period. Those that came with an import don't count, because nobody knows
    /// when that was.
    /// </summary>
    Task<int> CountNewLinesAsync(
        Guid learnerId, DateTimeOffset from, DateTimeOffset until, CancellationToken cancellationToken);

    /// <summary>Notes an email before it's sent.</summary>
    /// <returns>False when it was noted already. Then another run has sent it, or is sending it now.</returns>
    Task<bool> NoteAsync(
        Guid userId, EmailKind kind, DateOnly day, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>It wasn't sent after all, so the next run can try again.</summary>
    Task ForgetAsync(Guid userId, EmailKind kind, DateOnly day, CancellationToken cancellationToken);
}

/// <param name="OffKey">For the links that switch emails off.</param>
public sealed record Recipient(Guid UserId, Guid LearnerId, string? TimeZone, byte[] OffKey);
