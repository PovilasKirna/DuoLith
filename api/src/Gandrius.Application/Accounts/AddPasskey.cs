using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Gives an account a passkey, and then tells its owner.</summary>
public sealed class AddPasskey(IPasskeyStore passkeys, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="learner">Whose account it is.</param>
    /// <param name="where">The browser it came from, in words. The passkey is called that too.</param>
    public async Task<AddPasskeyOutcome> ExecuteAsync(
        RememberedLearner learner, PasskeyAnswer answer, Uri site, string where)
    {
        // Like deleting, it goes on when the browser hangs up, so that the owner always hears about it.
        var now = clock.GetUtcNow();
        var added = await passkeys.AddAsync(learner, answer, where, site, now, CancellationToken.None);
        if (added.Outcome is AddPasskeyOutcome.Added)
        {
            await emails.SendPasskeyAddedAsync(added.Addresses, now, where);
        }

        return added.Outcome;
    }
}
