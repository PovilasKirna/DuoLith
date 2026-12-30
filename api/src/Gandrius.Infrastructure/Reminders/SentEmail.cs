namespace Gandrius.Infrastructure.Reminders;

/// <summary>Noted before an email goes out. The table takes each only once, so two runs can't both send it.</summary>
/// <param name="Day">
/// Today for a streak, the Monday for a summary, and the last day with a lesson for someone who has been away.
/// </param>
internal sealed record SentEmail(Guid UserId, EmailKind Kind, DateOnly Day, DateTimeOffset NotedAt);

/// <summary>Saved by name.</summary>
internal enum EmailKind
{
    StreakReminder,
    WeeklySummary,
    BeenAway,
}
