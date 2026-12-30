using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Marks an account as deleted, and then tells its owner.</summary>
public sealed class DeleteAccount(IAccountStore accounts, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="where">The browser it came from, in words.</param>
    public async Task<DeleteOutcome> ExecuteAsync(RememberedLearner learner, string where)
    {
        // It goes on when the browser hangs up. Otherwise the account could be gone without a word to its owner.
        var now = clock.GetUtcNow();
        var deleted = await accounts.DeleteAsync(learner, now, CancellationToken.None);
        if (deleted.Outcome is DeleteOutcome.Deleted)
        {
            // The account is gone either way. Why an email couldn't be sent is in the log.
            await emails.SendDeletedAsync(deleted.Addresses ?? [], now, where);
        }

        return deleted.Outcome;
    }
}
