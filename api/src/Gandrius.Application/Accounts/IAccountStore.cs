using Gandrius.Application.Progress;

namespace Gandrius.Application.Accounts;

public interface IAccountStore
{
    /// <summary>
    /// Finds the account of this person, or makes one. A new account gets the guest's learner, whose key and cookies end
    /// with it. Without a guest, or when that learner already has an account, it gets a new learner. Signing in brings back
    /// an account that was marked as deleted.
    /// <para>
    /// Google and an emailed code find the same account when they show that the same address is theirs. Then both are
    /// ways to sign in to it.
    /// </para>
    /// </summary>
    /// <param name="guest">Who the browser's cookie belongs to.</param>
    /// <returns>Null when the account wants a second step. Then nothing has changed.</returns>
    Task<SignedIn?> SignInAsync(
        ProvenIdentity person, Guid? guest, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>The second step for someone who has done the first. Too many wrong codes lock it for an hour.</summary>
    /// <param name="code">From the authenticator app, or a recovery code.</param>
    Task<SecondStep> FinishSignInAsync(
        ProvenIdentity person, string code, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Whether signing in would find an account, also when it was marked as deleted.</summary>
    Task<bool> ExistsAsync(ProvenIdentity person, CancellationToken cancellationToken);

    /// <summary>
    /// From now on, this person can sign in to the learner's account too. An account has at most one of each way, so that
    /// its owner knows which address belongs to which.
    /// </summary>
    Task<AddedWay> AddWayAsync(RememberedLearner learner, ProvenIdentity person, CancellationToken cancellationToken);

    /// <summary>Empty for a guest.</summary>
    Task<IReadOnlyList<WayToSignIn>> FindWaysToSignInAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>Whether to offer the owner a passkey. That's once for each account, and not when it has one.</summary>
    Task<bool> IsOfferDueAsync(Guid learnerId, CancellationToken cancellationToken);

    /// <summary>They have said what they want, so nobody asks again.</summary>
    Task AnswerOfferAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>
    /// Marks the account's learner as deleted and ends all cookies. Everything stays, so that signing in brings it back. For
    /// a guest, it does nothing.
    /// </summary>
    Task<DeletedAccount> DeleteAsync(RememberedLearner learner, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>By the address from Google, or the one that gets the codes. The deleted ones too.</summary>
    Task<IReadOnlyList<LearnerWithAccount>> FindByAddressAsync(string address, CancellationToken cancellationToken);

    /// <summary>
    /// Removes a learner, or a guest, with everything about them. Only the hash of a guest key stays, as ended, so that a
    /// browser that still has the progress can't bring them back.
    /// </summary>
    Task<EraseResult> EraseAsync(Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <param name="IsNew">They have made the account with this.</param>
/// <param name="GoogleAdded">Where to write to the owner, when this gave their account Google as a way to sign in.</param>
public sealed record SignedIn(
    RememberedLearner Learner, bool IsNew = false, IReadOnlyList<EmailAddress>? GoogleAdded = null);

/// <param name="Addresses">Those that belong to it, once it's deleted.</param>
public sealed record DeletedAccount(DeleteOutcome Outcome, IReadOnlyList<EmailAddress>? Addresses = null);

public enum DeleteOutcome
{
    Deleted,

    /// <summary>Nobody else could give a role to anyone.</summary>
    IsLastAdmin,

    /// <summary>The cookie had ended already. Otherwise a late request could delete what is back by then.</summary>
    SignedOut,
}

/// <param name="IsErased">False when nothing was removed.</param>
/// <param name="JoinedAccount">
/// The account that this guest has joined, which has the same history. Only that can be erased, and the guest goes with it.
/// </param>
public sealed record EraseResult(bool IsErased, Guid? JoinedAccount = null);

public sealed record LearnerWithAccount(Guid Id, DateTimeOffset CreatedAt, DateTimeOffset LastSeenAt, bool IsDeleted);

/// <param name="Address">The email address that belongs to it, if there is one.</param>
public sealed record WayToSignIn(string Way, string? Address)
{
    /// <summary>With a code. What it calls the person is their address.</summary>
    public const string Email = "email";
}

/// <summary>Who someone has shown to be, in one of the ways to sign in.</summary>
/// <param name="Id">What this way calls the person. Google's id never moves to someone else.</param>
/// <param name="VerifiedEmail">From Google, for emails about the account.</param>
/// <param name="OwnsEmail">
/// Whether Google is sure that this address is still theirs. Only then does it also find an account. An address that was
/// verified once can belong to someone else by now.
/// </param>
public sealed record ProvenIdentity(string Way, string Id, string? VerifiedEmail, bool OwnsEmail = false);
