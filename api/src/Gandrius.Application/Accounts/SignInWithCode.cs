using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Signs someone in who has typed the code from their email.</summary>
public sealed class SignInWithCode(IEmailCodeStore codes, IAccountStore accounts, TimeProvider clock)
{
    /// <param name="guest">Who the browser's cookie belongs to.</param>
    /// <param name="mayCreate">
    /// Whether they know that there's no account with this address yet. Someone who has used Google before would otherwise
    /// get a second account without noticing.
    /// </param>
    public async Task<CodeSignIn> ExecuteAsync(
        EmailAddress address,
        BrowserSecret browser,
        string code,
        Guid? guest,
        bool mayCreate,
        CancellationToken cancellationToken)
    {
        var now = clock.GetUtcNow();
        var check = await codes.CheckAsync(address, browser, code, now, cancellationToken);
        if (!check.IsRight)
        {
            return check.TriesLeft > 0
                ? new CodeSignIn(CodeOutcome.Wrong, check.TriesLeft)
                : new CodeSignIn(CodeOutcome.Ended);
        }

        var person = new ProvenIdentity(WayToSignIn.Email, address.Value, VerifiedEmail: null);
        if (!mayCreate && !await accounts.ExistsAsync(person, cancellationToken))
        {
            return new CodeSignIn(CodeOutcome.NoAccount);
        }

        var learner = await codes.UseAsync(
            browser, now, cancellation => accounts.SignInAsync(person, guest, now, cancellation), cancellationToken);
        return learner is null
            ? new CodeSignIn(CodeOutcome.Ended)
            : new CodeSignIn(CodeOutcome.SignedIn, Learner: learner);
    }
}

/// <param name="TriesLeft">After a wrong code.</param>
/// <param name="Learner">Once they're signed in.</param>
public sealed record CodeSignIn(CodeOutcome Outcome, int TriesLeft = 0, RememberedLearner? Learner = null);

public enum CodeOutcome
{
    SignedIn,

    /// <summary>The code is right and still works, but nobody has signed in with this address before.</summary>
    NoAccount,

    Wrong,

    /// <summary>Too old, used, tried too often, replaced by a newer one, or from another browser.</summary>
    Ended,
}
