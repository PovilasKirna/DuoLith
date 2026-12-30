using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Marks an account as deleted, and then tells its owner.</summary>
public sealed class DeleteAccount(IAccountStore accounts, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="where">The browser it came from, in words.</param>
    /// <returns>False when nobody is signed in with this cookie any more.</returns>
    public async Task<bool> ExecuteAsync(RememberedLearner learner, string where)
    {
        // It goes on when the browser hangs up. Otherwise the account could be gone without a word to its owner.
        var now = clock.GetUtcNow();
        if (await accounts.DeleteAsync(learner, now, CancellationToken.None) is not { } addresses)
        {
            return false;
        }

        // The account is gone either way. Why an email couldn't be sent is in the log.
        await emails.SendDeletedAsync(addresses, now, where);
        return true;
    }
}
