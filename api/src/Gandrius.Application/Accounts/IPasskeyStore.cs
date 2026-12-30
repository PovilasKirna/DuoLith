using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>
/// Passkeys belong to an account, and each only works on the site that made it. The browser gets a question, and the phone
/// or computer signs the answer. Between the two, the browser keeps the state, which nobody may read or change.
/// </summary>
public interface IPasskeyStore
{
    /// <summary>More than anyone needs. Without a limit, one account could fill the database.</summary>
    const int Limit = 20;

    /// <summary>How long a question can be answered.</summary>
    static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(10);

    /// <summary>The newest first. Empty for a guest.</summary>
    Task<IReadOnlyList<Passkey>> FindAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>Asks the browser to make a passkey. The devices that have one for this account already refuse.</summary>
    /// <returns>Null for a guest.</returns>
    Task<PasskeyQuestion?> AskForNewAsync(Guid learnerId, Uri site, CancellationToken cancellationToken);

    /// <summary>Asks the browser for any passkey of this site. The learner picks one, so nobody has to say who they are.</summary>
    Task<PasskeyQuestion> AskAsync(Uri site);

    /// <param name="name">Tells it apart from the others in the settings.</param>
    Task<AddedPasskey> AddAsync(
        RememberedLearner learner,
        PasskeyAnswer answer,
        string name,
        Uri site,
        DateTimeOffset now,
        CancellationToken cancellationToken);

    /// <summary>Like every way to sign in, it brings back an account that was marked as deleted.</summary>
    /// <returns>Null when the answer is wrong or was used before, or the passkey was removed.</returns>
    Task<RememberedLearner?> SignInAsync(
        PasskeyAnswer answer, Uri site, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>
    /// Removes it and ends all cookies, because whoever used it can still be signed in. When it's gone already, nothing
    /// changes.
    /// </summary>
    /// <returns>For the browser that asked, a learner whose cookie counts. Null when its cookie had ended already.</returns>
    Task<RememberedLearner?> RemoveAsync(RememberedLearner learner, byte[] id, CancellationToken cancellationToken);
}

public sealed record Passkey(byte[] Id, string Name, DateTimeOffset CreatedAt);

/// <param name="Options">For the browser's own functions for passkeys, as JSON.</param>
/// <param name="State">What the answer has to fit. It must come back unchanged.</param>
public sealed record PasskeyQuestion(string Options, string State);

/// <param name="Credential">What the browser's own functions gave back, as JSON.</param>
/// <param name="State">From the question.</param>
public sealed record PasskeyAnswer(string Credential, string State);

/// <param name="Addresses">Where to write to the owner, once it's added.</param>
public sealed record AddedPasskey(AddPasskeyOutcome Outcome, IReadOnlyList<EmailAddress> Addresses);

public enum AddPasskeyOutcome
{
    Added,

    /// <summary>The answer doesn't fit the question or this browser, or was used before.</summary>
    Refused,

    /// <summary>The account has as many as it can have.</summary>
    TooMany,

    /// <summary>The cookie has ended meanwhile, or belongs to a guest.</summary>
    SignedOut,
}
