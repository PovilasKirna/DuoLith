using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Signs someone in whom Google knows. Someone new is welcomed, and an owner hears when Google is new to them.</summary>
public sealed class SignInWithGoogle(
    IAccountStore accounts, WelcomeNewcomer welcome, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="guest">Who the browser's cookie belongs to.</param>
    /// <param name="where">The browser it came from, in words.</param>
    /// <returns>Null when the account wants a second step.</returns>
    public async Task<RememberedLearner?> ExecuteAsync(ProvenIdentity person, Guid? guest, string where)
    {
        // It goes on when the browser hangs up. Otherwise an account could get Google without a word to its owner.
        var now = clock.GetUtcNow();
        var signedIn = await accounts.SignInAsync(person, guest, now, CancellationToken.None);
        if (signedIn?.IsNew is true)
        {
            await welcome.ExecuteAsync(person);
        }

        if (signedIn?.GoogleAdded is { } addresses)
        {
            await emails.SendWayAddedAsync(addresses, "Google", now, where);
        }

        return signedIn?.Learner;
    }
}
