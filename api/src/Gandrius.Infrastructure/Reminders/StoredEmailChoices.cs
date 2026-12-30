using System.Security.Cryptography;

namespace Gandrius.Infrastructure.Reminders;

/// <summary>
/// The emails that someone switched on. The times show that they agreed, and since when. Someone who never switched one on
/// has no row.
/// </summary>
internal sealed class StoredEmailChoices
{
    private const int KeyLength = 32;

    public required Guid UserId { get; init; }

    /// <summary>In the links that switch emails off. It stays the same, so that a link in an old email still works.</summary>
    public byte[] OffKey { get; init; } = RandomNumberGenerator.GetBytes(KeyLength);

    /// <summary>Null when it's off, like the other two.</summary>
    public DateTimeOffset? StreakReminderSince { get; set; }

    public DateTimeOffset? WeeklySummarySince { get; set; }

    public DateTimeOffset? BeenAwaySince { get; set; }

    public string? TimeZone { get; set; }
}
