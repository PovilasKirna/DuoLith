using Gandrius.Application.Progress;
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
        RememberedLearner learner, EmailChoices choices, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                // Two first choices at once would both add a row. And the account can be deleted while this waits.
                var isStillValid = (await database.LockLearnerAsync(learner.Id, cancellation))?.Stamp == learner.Stamp;
                var userId = await database.Users.Where(account => account.LearnerId == learner.Id)
                    .Select(account => (Guid?)account.Id).SingleOrDefaultAsync(cancellation);
                if (!isStillValid || userId is not { } id)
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

    public Task SwitchOffAsync(
        byte[] offKey, IReadOnlyCollection<EmailKind> kinds, CancellationToken cancellationToken)
    {
        var (streak, week, away) = (
            kinds.Contains(EmailKind.StreakReminder),
            kinds.Contains(EmailKind.WeeklySummary),
            kinds.Contains(EmailKind.BeenAway));

        // In one statement, so that nothing can come in between.
        return database.EmailChoices.Where(row => row.OffKey == offKey).ExecuteUpdateAsync(
            set => set
                .SetProperty(row => row.StreakReminderSince, row => streak ? null : row.StreakReminderSince)
                .SetProperty(row => row.WeeklySummarySince, row => week ? null : row.WeeklySummarySince)
                .SetProperty(row => row.BeenAwaySince, row => away ? null : row.BeenAwaySince)
                .SetProperty(
                    row => row.TimeZone,
                    row => (streak || row.StreakReminderSince == null)
                        && (week || row.WeeklySummarySince == null)
                        && (away || row.BeenAwaySince == null) ? null : row.TimeZone),
            cancellationToken);
    }
}
