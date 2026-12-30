using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>The second step. The owner hears about a recovery code, and about Google as a new way to sign in.</summary>
public sealed class FinishSignIn(IAccountStore accounts, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="person">Who the first step has shown them to be.</param>
    /// <param name="code">From the app, or a recovery code.</param>
    /// <param name="where">The browser it came from, in words.</param>
    public async Task<SecondStep> ExecuteAsync(ProvenIdentity person, string code, string where)
    {
        // It goes on when the browser hangs up. Otherwise a recovery code could be gone without a word to the owner.
        var now = clock.GetUtcNow();
        var step = await accounts.FinishSignInAsync(person, code, now, CancellationToken.None);
        if (step.RecoveryCode is { } used)
        {
            await emails.SendRecoveryCodeUsedAsync(used.Addresses, used.Left, now, where);
        }

        if (step.GoogleAdded is { } addresses)
        {
            await emails.SendWayAddedAsync(addresses, "Google", now, where);
        }

        return step;
    }
}

/// <param name="Learner">Once they're signed in.</param>
/// <param name="WasChecked">False when the second step was switched off meanwhile, so that any code would do.</param>
/// <param name="RecoveryCode">When it was one, and not from the app.</param>
/// <param name="GoogleAdded">Where to write to the owner, when this gave their account Google as a way to sign in.</param>
public sealed record SecondStep(
    SecondStepOutcome Outcome,
    RememberedLearner? Learner = null,
    bool WasChecked = false,
    UsedRecoveryCode? RecoveryCode = null,
    IReadOnlyList<EmailAddress>? GoogleAdded = null);

/// <param name="Left">How many the account still has.</param>
/// <param name="Addresses">Where to write to the owner.</param>
public sealed record UsedRecoveryCode(int Left, IReadOnlyList<EmailAddress> Addresses);

public enum SecondStepOutcome
{
    SignedIn,

    Wrong,

    /// <summary>Too many wrong codes. For an hour, only a passkey helps.</summary>
    Locked,

    /// <summary>The first step is too long ago, or the account was erased meanwhile.</summary>
    Ended,
}
