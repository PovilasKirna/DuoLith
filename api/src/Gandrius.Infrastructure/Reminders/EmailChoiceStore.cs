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

                Change(row, choices, now);
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);

    public Task MoveAsync(Guid learnerId, string timeZone, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                // Like saving, so that no time zone is left once everything is off.
                await database.LockLearnerAsync(learnerId, cancellation);
                await database.EmailChoices
                    .Where(row => database.Users.Any(account => account.Id == row.UserId && account.LearnerId == learnerId))
                    .Where(row => row.StreakReminderSince != null || row.WeeklySummarySince != null || row.BeenAwaySince != null)
                    .Where(row => row.TimeZone != timeZone)
                    .ExecuteUpdateAsync(set => set.SetProperty(row => row.TimeZone, timeZone), cancellation);
                return true;
            },
            cancellationToken);

    public Task SwitchOffAsync(
        byte[] offKey, IReadOnlyCollection<EmailKind> kinds, CancellationToken cancellationToken) =>
        database.InTransactionAsync(
            async cancellation =>
            {
                var learnerId = await (from row in database.EmailChoices
                                       where row.OffKey == offKey
                                       join account in database.Users on row.UserId equals account.Id
                                       select (Guid?)account.LearnerId).SingleOrDefaultAsync(cancellation);
                if (learnerId is not { } id)
                {
                    return false;
                }

                // Like saving, so that they wait for each other.
                await database.LockLearnerAsync(id, cancellation);
                if (await database.EmailChoices.SingleOrDefaultAsync(row => row.OffKey == offKey, cancellation) is not { } choices)
                {
                    return false;
                }

                var left = new EmailChoices(
                    choices.StreakReminderSince is not null && !kinds.Contains(EmailKind.StreakReminder),
                    choices.WeeklySummarySince is not null && !kinds.Contains(EmailKind.WeeklySummary),
                    choices.BeenAwaySince is not null && !kinds.Contains(EmailKind.BeenAway),
                    choices.TimeZone);
                Change(choices, left, now: default);
                await database.SaveChangesAsync(cancellation);
                return true;
            },
            cancellationToken);

    /// <param name="now">For the ones that weren't on yet.</param>
    private static void Change(StoredEmailChoices row, EmailChoices choices, DateTimeOffset now)
    {
        var at = now.ToUniversalTime();
        row.StreakReminderSince = choices.StreakReminder ? row.StreakReminderSince ?? at : null;
        row.WeeklySummarySince = choices.WeeklySummary ? row.WeeklySummarySince ?? at : null;
        row.BeenAwaySince = choices.BeenAway ? row.BeenAwaySince ?? at : null;
        row.TimeZone = choices.IsAnyOn ? choices.TimeZone : null;
    }
}
