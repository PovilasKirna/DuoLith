using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>Gives an account a second way to sign in, and then tells its owner.</summary>
public sealed class AddWayToSignIn(
    IAccountStore accounts, IEmailCodeStore codes, IAccountEmails emails, TimeProvider clock)
{
    /// <param name="learner">Whose account it is.</param>
    /// <param name="where">The browser it came from, in words.</param>
    public async Task<AddOutcome> ExecuteAsync(RememberedLearner learner, ProvenIdentity person, string where)
    {
        // Like deleting, it goes on when the browser hangs up, so that the owner always hears about it.
        var added = await accounts.AddWayAsync(learner, person, CancellationToken.None);
        await TellAsync(added, person, where);
        return added.Outcome;
    }

    /// <summary>Adds the address that got a code. The code is used up, unless it's wrong.</summary>
    public async Task<CodeAddition> ExecuteAsync(
        RememberedLearner learner, EmailAddress address, BrowserSecret browser, string code, string where)
    {
        var now = clock.GetUtcNow();
        var check = await codes.CheckAsync(address, browser, code, now, CancellationToken.None);
        if (!check.IsRight)
        {
            return new CodeAddition(Outcome: null, check.TriesLeft);
        }

        var person = new ProvenIdentity(WayToSignIn.Email, address.Value, VerifiedEmail: null);
        var added = await codes.UseAsync(
            browser, now, cancellation => accounts.AddWayAsync(learner, person, cancellation), CancellationToken.None);
        if (added is null)
        {
            return new CodeAddition(Outcome: null);
        }

        await TellAsync(added, person, where);
        return new CodeAddition(added.Outcome);
    }

    private Task TellAsync(AddedWay added, ProvenIdentity person, string where) =>
        added.Outcome is AddOutcome.Added
            ? emails.SendWayAddedAsync(
                added.Addresses, person.Way == WayToSignIn.Email ? person.Id : "Google", clock.GetUtcNow(), where)
            : Task.CompletedTask;
}

/// <param name="Outcome">Null when the code wasn't right, or has ended.</param>
/// <param name="TriesLeft">After a wrong code. Zero when only a new one helps.</param>
public sealed record CodeAddition(AddOutcome? Outcome, int TriesLeft = 0);

/// <param name="Addresses">Where to write to the owner, once it's added. The new one too.</param>
public sealed record AddedWay(AddOutcome Outcome, IReadOnlyList<EmailAddress> Addresses);

public enum AddOutcome
{
    Added,

    /// <summary>It was added before, such as by the same request whose answer got lost.</summary>
    AlreadyThere,

    /// <summary>Whoever signs in with it gets another account, which can be marked as deleted.</summary>
    Taken,

    /// <summary>The account has another Google account, or another address that gets codes.</summary>
    HasAnother,

    /// <summary>The cookie has ended meanwhile, or belongs to a guest.</summary>
    SignedOut,
}
