using Gandrius.Application.Accounts;

namespace Gandrius.Application.Admin;

/// <summary>Who has a role in the admin panel, and the accounts that could get one.</summary>
public interface IPeopleStore
{
    /// <summary>The first one first.</summary>
    Task<IReadOnlyList<PersonWithRole>> ListAsync(CancellationToken cancellationToken);

    /// <summary>
    /// By the address from Google, or the one that gets the codes. Mostly one, but two accounts can share an address when
    /// Google wasn't sure whose it is.
    /// </summary>
    Task<IReadOnlyList<FoundPerson>> FindAsync(EmailAddress address, CancellationToken cancellationToken);

    /// <summary>Also gives someone with a role another one, or another name.</summary>
    /// <param name="by">The admin who does it. Null for the command, when there may be nobody in the panel yet.</param>
    Task<RoleChange> GiveRoleAsync(
        Guid? by, Guid learnerId, MemberName name, Role role, DateTimeOffset now, CancellationToken cancellationToken);

    Task<RoleChange> TakeRoleAsync(Guid by, Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Ends every cookie of theirs, for a lost phone or laptop.</summary>
    /// <returns>False when there's no such account.</returns>
    Task<bool> SignOutAsync(Guid by, Guid learnerId, DateTimeOffset now, CancellationToken cancellationToken);
}

/// <param name="GivenBy">What the others call whoever gave it. Null for the command, or when they have left.</param>
/// <param name="LastHereAt">In the panel. Null when they haven't opened it yet.</param>
public sealed record PersonWithRole(
    Member Member,
    IReadOnlyList<EmailAddress> Addresses,
    DateTimeOffset Since,
    string? GivenBy,
    DateTimeOffset? LastHereAt);

/// <param name="Name">What the others call them, also when their role was taken away. Null when they never had one.</param>
public sealed record FoundPerson(
    Guid LearnerId,
    IReadOnlyList<EmailAddress> Addresses,
    DateTimeOffset LearningSince,
    DateTimeOffset LastSeenAt,
    bool HasPasskey,
    bool HasTwoSteps,
    string? Name,
    Role? Role);

/// <param name="News">Who has to hear about it. Null when their role is what it was.</param>
public sealed record RoleChange(RoleOutcome Outcome, RoleNews? News = null);

public enum RoleOutcome
{
    /// <summary>They have what was asked for, also when they had it before.</summary>
    Done,

    /// <summary>Nobody has this id, or it's a guest, or the account is deleted.</summary>
    NoAccount,

    /// <summary>They have neither a passkey nor two steps, so they couldn't get in.</summary>
    NoKey,

    /// <summary>An admin stays one until another admin changes that. So there's always one.</summary>
    IsYourself,

    /// <summary>Whoever asked isn't an admin any more.</summary>
    NotAdmin,
}

/// <summary>What the emails about a role say, and who gets them.</summary>
/// <param name="By">What the others call the admin who did it.</param>
/// <param name="Before">Null when they had none.</param>
/// <param name="After">Null when it was taken away.</param>
/// <param name="Person">Where to write to them.</param>
/// <param name="Admins">Where to write to every admin except them.</param>
public sealed record RoleNews(
    MemberName Name,
    string By,
    Role? Before,
    Role? After,
    IReadOnlyList<EmailAddress> Person,
    IReadOnlyList<EmailAddress> Admins);
