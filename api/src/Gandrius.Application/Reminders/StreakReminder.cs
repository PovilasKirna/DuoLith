using System.Collections.Immutable;
using Gandrius.Domain.Progress;

namespace Gandrius.Application.Reminders;

/// <summary>For a streak that ends tonight.</summary>
public sealed class StreakReminder(IReminderStore reminders) : IReminder
{
    private const int ShortestStreak = 2;

    private static readonly TimeOnly From = new(19, 0);
    private static readonly TimeOnly Until = new(22, 0);

    public EmailKind Kind => EmailKind.StreakReminder;

    public async Task<DueReminder?> FindAsync(
        Recipient person, DateTimeOffset local, CancellationToken cancellationToken)
    {
        if (!TimeOnly.FromDateTime(local.DateTime).IsBetween(From, Until))
        {
            return null;
        }

        var today = DateOnly.FromDateTime(local.DateTime);
        var xp = await reminders.FindXpByDayAsync(person.LearnerId, cancellationToken);
        var progress = LearnerProgress.Blank with { XpByDay = xp.ToImmutableDictionary() };
        var days = progress.StreakOn(today);
        return progress.XpOn(today) == 0 && days >= ShortestStreak
            ? new DueReminder(today, new StreakEmail(days))
            : null;
    }
}
