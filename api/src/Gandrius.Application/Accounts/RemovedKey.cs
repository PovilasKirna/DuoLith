using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

/// <summary>What became of removing a passkey, or switching off the two steps.</summary>
/// <param name="Learner">For the browser that asked, a learner whose cookie counts. Only once it's removed.</param>
/// <param name="Addresses">Where to write to the owner. Empty when nothing has changed.</param>
public sealed record RemovedKey(
    RemoveKeyOutcome Outcome, RememberedLearner? Learner = null, IReadOnlyList<EmailAddress>? Addresses = null);

public enum RemoveKeyOutcome
{
    /// <summary>Also when it was gone already.</summary>
    Removed,

    /// <summary>
    /// The account has a role in the admin panel. Without a passkey or two steps, it would be open to whoever reads the
    /// owner's emails.
    /// </summary>
    IsLastOfMember,

    /// <summary>The cookie has ended meanwhile, or belongs to a guest.</summary>
    SignedOut,
}
