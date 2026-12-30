using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Signs someone in who has typed the code from their email.</summary>
public sealed class SignInWithCode(
    IEmailCodeStore codes, IAccountStore accounts, WelcomeNewcomer welcome, TimeProvider clock)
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

        var result = await codes.UseAsync(
            browser,
            now,
            async cancellation =>
            {
                var signedIn = await accounts.SignInAsync(person, guest, now, cancellation);
                return signedIn is null
                    ? new CodeSignIn(CodeOutcome.NeedsSecondStep, Person: person)
                    : new CodeSignIn(CodeOutcome.SignedIn, Learner: signedIn.Learner, IsNew: signedIn.IsNew);
            },
            cancellationToken);
        if (result?.IsNew is true)
        {
            await welcome.ExecuteAsync(person);
        }

        return result ?? new CodeSignIn(CodeOutcome.Ended);
    }
}

/// <param name="TriesLeft">After a wrong code.</param>
/// <param name="Learner">Once they're signed in.</param>
/// <param name="Person">Who needs the second step.</param>
/// <param name="IsNew">Whether this made their account.</param>
public sealed record CodeSignIn(
    CodeOutcome Outcome,
    int TriesLeft = 0,
    RememberedLearner? Learner = null,
    ProvenIdentity? Person = null,
    bool IsNew = false);

public enum CodeOutcome
{
    SignedIn,

    /// <summary>The code was right, but the account wants a second step.</summary>
    NeedsSecondStep,

    /// <summary>The code is right and still works, but nobody has signed in with this address before.</summary>
    NoAccount,

    Wrong,

    /// <summary>Too old, used, tried too often, replaced by a newer one, or from another browser.</summary>
    Ended,
}
