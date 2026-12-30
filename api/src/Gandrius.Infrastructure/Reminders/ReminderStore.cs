using Gandrius.Application.Reminders;
using Gandrius.Infrastructure.Database;
using Microsoft.EntityFrameworkCore;

namespace Gandrius.Infrastructure.Reminders;

internal sealed class ReminderStore(GandriusDbContext database) : IReminderStore
{
    public Task<int> CountPeopleAsync(CancellationToken cancellationToken) => database.Users.CountAsync(
        account => database.Learners.Any(learner => learner.Id == account.LearnerId && learner.DeletedAt == null),
        cancellationToken);
}
