using Microsoft.AspNetCore.Identity;

namespace Gandrius.Infrastructure.Accounts;

/// <summary>
/// The ways one learner can sign in. The email address is the one from Google, and it's confirmed when Google is sure that
/// it's still theirs. Identity also has columns for passwords and phone numbers, which stay empty.
/// </summary>
internal sealed class Account : IdentityUser<Guid>
{
    public required Guid LearnerId { get; init; }

    /// <summary>When its owner answered the page that offers a passkey, whatever they said.</summary>
    public DateTimeOffset? OfferAnsweredAt { get; init; }
}

/// <summary>
/// A guest key that isn't worth anything any more. A late request with it would otherwise make a new, empty guest.
/// </summary>
/// <param name="LearnerId">The account's learner that the guest became.</param>
internal sealed record EndedGuestKey(byte[] Hash, Guid? LearnerId, DateTimeOffset EndedAt);
