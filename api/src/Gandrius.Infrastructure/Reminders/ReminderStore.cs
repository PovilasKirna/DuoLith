using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Reminders;

internal sealed class ReminderStore(GandriusDbContext database) : IReminderStore
{
    public async Task<IReadOnlyList<Recipient>> FindRecipientsAsync(EmailKind kind, CancellationToken cancellationToken)
    {
        var switchedOn = kind switch
        {
            EmailKind.StreakReminder => database.EmailChoices.Where(row => row.StreakReminderSince != null),
            EmailKind.WeeklySummary => database.EmailChoices.Where(row => row.WeeklySummarySince != null),
            _ => database.EmailChoices.Where(row => row.BeenAwaySince != null),
        };
        return await (from row in switchedOn
                      join account in database.Users on row.UserId equals account.Id
                      join learner in database.Learners on account.LearnerId equals learner.Id
                      where learner.DeletedAt == null
                      orderby account.Id
                      select new Recipient(account.Id, learner.Id, row.TimeZone, row.OffKey)).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyDictionary<DateOnly, int>> FindXpByDayAsync(
        Guid learnerId, CancellationToken cancellationToken) =>
        await database.DailyXp.AsNoTracking().Where(row => row.LearnerId == learnerId)
            .ToDictionaryAsync(row => row.Day, row => row.Xp, cancellationToken);

    public async Task<bool> NoteAsync(
        Guid userId, EmailKind kind, DateOnly day, DateTimeOffset now, CancellationToken cancellationToken) =>
        await database.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO accounts.sent_emails (user_id, kind, day, noted_at)
            VALUES ({userId}, {kind.ToString()}, {day}, {now.ToUniversalTime()}) ON CONFLICT DO NOTHING
            """,
            cancellationToken) > 0;

    public Task ForgetAsync(Guid userId, EmailKind kind, DateOnly day, CancellationToken cancellationToken) =>
        database.SentEmails.Where(email => email.UserId == userId && email.Kind == kind && email.Day == day)
            .ExecuteDeleteAsync(cancellationToken);
}
