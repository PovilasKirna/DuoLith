using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Reminders;

internal sealed class EmailChoiceStore(GandriusDbContext database) : IEmailChoiceStore
{
    public async Task<EmailChoices> FindAsync(Guid learnerId, CancellationToken cancellationToken) =>
        await (from account in database.Users
               where account.LearnerId == learnerId
               join row in database.EmailChoices on account.Id equals row.UserId
               select new EmailChoices(
                   row.StreakReminderSince != null, row.WeeklySummarySince != null, row.BeenAwaySince != null, row.TimeZone))
            .SingleOrDefaultAsync(cancellationToken) ?? EmailChoices.AllOff;

    public Task<bool> SaveAsync(
        Guid learnerId, EmailChoices choices, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                // Two first choices at once would both add a row.
                await database.LockLearnerAsync(learnerId, cancellation);
                var userId = await database.Users.Where(account => account.LearnerId == learnerId)
                    .Select(account => (Guid?)account.Id).SingleOrDefaultAsync(cancellation);
                if (userId is not { } id)
                {
                    return false;
                }

                var row = await database.EmailChoices.SingleOrDefaultAsync(row => row.UserId == id, cancellation);
                if (row is null)
                {
                    if (!choices.IsAnyOn)
                    {
                        return true;
                    }

                    row = new StoredEmailChoices { UserId = id };
                    database.Add(row);
                }

                var at = now.ToUniversalTime();
                row.StreakReminderSince = choices.StreakReminder ? row.StreakReminderSince ?? at : null;
                row.WeeklySummarySince = choices.WeeklySummary ? row.WeeklySummarySince ?? at : null;
                row.BeenAwaySince = choices.BeenAway ? row.BeenAwaySince ?? at : null;
                row.TimeZone = choices.IsAnyOn ? choices.TimeZone : null;
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);
}
